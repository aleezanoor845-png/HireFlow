import dataSource from '../data-source';
import { hashPassword } from '../../auth/password-hasher';
import { spawnSync } from 'node:child_process';

const reservedPrefix = 'd1000000-0000-4000-8000-0000000000';
const accounts = [
  ['01','demo.candidate.one@hireflow.invalid','Demo Candidate One','CANDIDATE'],
  ['02','demo.candidate.two@hireflow.invalid','Demo Candidate Two','CANDIDATE'],
  ['03','demo.candidate.three@hireflow.invalid','Demo Candidate Three','CANDIDATE'],
  ['04','demo.recruiter.one@hireflow.invalid','Demo Recruiter One','RECRUITER'],
  ['05','demo.recruiter.two@hireflow.invalid','Demo Recruiter Two','RECRUITER'],
  ['06','demo.interviewer.one@hireflow.invalid','Demo Interviewer One','INTERVIEWER'],
  ['07','demo.interviewer.two@hireflow.invalid','Demo Interviewer Two','INTERVIEWER'],
] as const;

async function main() {
  const passwords: string[] = [];
  if (process.platform !== 'win32' || !process.stdin.isTTY) throw new Error('Run the shared demo seed from an interactive Windows PowerShell terminal.');
  try {
    for (const [, , name] of accounts) {
      while (true) {
        const password = readHidden(`${name} password (12–512 UTF-8 bytes): `);
        const byteLength = Buffer.byteLength(password, 'utf8');
        if (byteLength >= 12 && byteLength <= 512) {
          passwords.push(password);
          break;
        }
        process.stdout.write('Password must be 12–512 UTF-8 bytes. Please try again.\r\n');
      }
    }
    const hashes = await Promise.all(passwords.map(hashPassword));
    await dataSource.initialize();
    await dataSource.transaction(async (manager) => {
      const [{ db }] = await manager.query('SELECT current_database() AS db');
      if (db !== 'hireflow') throw new Error('Refusing to seed a database other than hireflow.');
      const migrations = await manager.query("SELECT name FROM migrations WHERE name IN ('CandidateSchema1795973046000','CreateSharedUsers1795973047000','RecruiterPlatform1795973048000','InterviewEvaluation1795973049000')");
      if (migrations.length !== 4) throw new Error('Required migrations are not all applied.');
      const expectedIds = [...accounts.map(([id]) => `${reservedPrefix}${id}`), ...[10,11,20,21,22,30,31,32,33,34,35,40,41,42,43].map((id) => `${reservedPrefix}${id}`)];
      const existingUsers = await manager.query('SELECT id,email,full_name,role,status FROM users WHERE email = ANY($1::varchar[]) OR id=ANY($2::uuid[])', [accounts.map((x) => x[1]), expectedIds]);
      const safeRerun = existingUsers.length === accounts.length && existingUsers.every((account: { id: string; email: string; full_name: string; role: string; status: string }) => {
        const spec = accounts.find((entry) => entry[1] === account.email);
        return spec && account.id === `${reservedPrefix}${spec[0]}` && account.full_name === spec[2] && account.role === spec[3] && account.status === 'ACTIVE';
      });
      if (existingUsers.length && !safeRerun) throw new Error('Shared demo identity conflict; refusing to modify any existing account.');
      const accountIdSet = accounts.map(([id]) => `${reservedPrefix}${id}`);
      const colliding = await manager.query('SELECT 1 FROM companies WHERE id=ANY($1::uuid[]) UNION ALL SELECT 1 FROM jobs WHERE id=ANY($1::uuid[]) UNION ALL SELECT 1 FROM applications WHERE id=ANY($1::uuid[]) UNION ALL SELECT 1 FROM interviews WHERE id=ANY($1::uuid[]) UNION ALL SELECT 1 FROM application_stage_history WHERE id=ANY($1::uuid[]) LIMIT 1', [expectedIds.filter((id) => !accountIdSet.includes(id))]);
      if (colliding.length) throw new Error('Shared demo record identifier conflict; refusing to overwrite existing data.');
      const skills = await manager.query('SELECT id,name FROM skills');
      const skillIds = new Map(skills.map((x: { id: string; name: string }) => [x.name, x.id]));
      const companyIds = [`${reservedPrefix}10`, `${reservedPrefix}11`];
      const jobIds = [`${reservedPrefix}20`, `${reservedPrefix}21`, `${reservedPrefix}22`];
      const userIds = accounts.map(([id]) => `${reservedPrefix}${id}`);
      const companyInfo = [
        ['Northstar Analytics (Demo)','Fictional analytics company for shared HireFlow demonstrations.','Data & Analytics','Lahore, Pakistan',0],
        ['Cedar Labs (Demo)','Fictional product studio for shared HireFlow demonstrations.','Software','Karachi, Pakistan',1],
      ] as const;
      const jobInfo = [
        ['Data Analyst',0,'Lahore, Pakistan','FULL_TIME','HYBRID','Analyze product data and communicate findings to help teams make informed decisions.',['PostgreSQL','Git']],
        ['Product Data Associate',0,'Remote, Pakistan','CONTRACT','REMOTE','Build reporting workflows and turn business questions into clear analytical insights.',['PostgreSQL','REST APIs']],
        ['Full Stack Developer',1,'Karachi, Pakistan','FULL_TIME','HYBRID','Deliver accessible product features across React interfaces and Node.js services.',['React','TypeScript','Node.js','PostgreSQL']],
      ] as const;
      for (const item of jobInfo) for (const skill of item[6]) if (!skillIds.has(skill)) throw new Error(`Required skill missing from shared catalog: ${skill}`);
      if (!safeRerun) for (let i = 0; i < accounts.length; i++) await manager.query('INSERT INTO users(id,email,full_name,password_hash,role,status) VALUES($1,$2,$3,$4,$5,\'ACTIVE\')', [userIds[i], accounts[i][1], accounts[i][2], hashes[i], accounts[i][3]]);
      const profileIds: string[] = [];
      for (let i = 0; i < 3; i++) {
        const current = await manager.query('SELECT id FROM candidate_profile WHERE user_id=$1', [userIds[i]]);
        const [{ id }] = current.length ? current : await manager.query('INSERT INTO candidate_profile(user_id) VALUES($1) RETURNING id', [userIds[i]]);
        profileIds.push(id);
      }
      for (let i = 0; i < 2; i++) {
        await manager.query('INSERT INTO companies(id,name,description,website,industry,location,created_by_user_id) VALUES($1,$2,$3,$4,$5,$6,$7)', [companyIds[i], companyInfo[i][0], companyInfo[i][1], 'https://demo.hireflow.invalid', companyInfo[i][2], companyInfo[i][3], userIds[3+i]]);
        await manager.query('INSERT INTO company_memberships(company_id,user_id,membership_role) VALUES($1,$2,\'OWNER\')', [companyIds[i], userIds[3+i]]);
      }
      for (let i = 0; i < jobInfo.length; i++) {
        const item = jobInfo[i]; const company = companyInfo[item[1]];
        await manager.query("INSERT INTO jobs(id,company_id,created_by_user_id,title,description,location,employment_type,work_mode,status,posted_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'PUBLISHED',now())", [jobIds[i], companyIds[item[1]], userIds[3+item[1]], item[0], item[5], item[2], item[3], item[4]]);
        for (const name of item[6]) await manager.query('INSERT INTO job_required_skills(job_id,skill_id) VALUES($1,$2)', [jobIds[i], skillIds.get(name)]);
      }
      const appSpecs = [[0,0,'UNDER_REVIEW'],[0,2,'INTERVIEW_SCHEDULED'],[1,1,'INTERVIEW_SCHEDULED'],[1,2,'REJECTED'],[2,0,'SHORTLISTED'],[2,1,'INTERVIEW_SCHEDULED']] as const;
      const appIds: string[] = [];
      for (let i = 0; i < appSpecs.length; i++) {
        const [candidate, job, status] = appSpecs[i]; const id = `${reservedPrefix}${30+i}`; appIds.push(id);
        await manager.query('INSERT INTO applications(id,candidate_profile_id,job_id,status) VALUES($1,$2,$3,$4) ON CONFLICT (candidate_profile_id,job_id) DO NOTHING', [id, profileIds[candidate], jobIds[job], status]);
        const [{ id: persistedId, status: persistedStatus }] = await manager.query('SELECT id,status FROM applications WHERE candidate_profile_id=$1 AND job_id=$2', [profileIds[candidate], jobIds[job]]);
        if (persistedId !== id || persistedStatus !== status) throw new Error('A seeded Candidate/job application conflicts with existing data; transaction rolled back.');
        const stages = status === 'UNDER_REVIEW' ? ['APPLIED','UNDER_REVIEW'] : status === 'SHORTLISTED' ? ['APPLIED','SHORTLISTED'] : status === 'REJECTED' ? ['APPLIED','UNDER_REVIEW','REJECTED'] : status === 'INTERVIEW_SCHEDULED' && candidate === 0 ? ['APPLIED','SHORTLISTED','INTERVIEW_SCHEDULED'] : ['APPLIED','UNDER_REVIEW','SHORTLISTED','INTERVIEW_SCHEDULED'];
        for (let si = 0; si < stages.length; si++) await manager.query('INSERT INTO application_stage_history(id,application_id,changed_by_user_id,previous_status,new_status,note) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING', [`${reservedPrefix}${60+i*5+si}`, id, userIds[3 + (job === 2 ? 1 : 0)], si ? stages[si-1] : null, stages[si], 'Shared local demonstration workflow.']);
      }
      const interviewSpecs = [[1,1,5,'SCHEDULED'],[5,0,6,'COMPLETED'],[4,0,5,'COMPLETED'],[0,0,6,'SCHEDULED']] as const;
      const evaluationIds: string[] = [];
      for (let i = 0; i < interviewSpecs.length; i++) {
        const [appNo, companyNo, interviewerNo, status] = interviewSpecs[i]; const id = `${reservedPrefix}${40+i}`;
        const starts = new Date(Date.now() + (status === 'COMPLETED' ? -7 : 7) * 86400000); starts.setUTCHours(15,0,0,0);
        await manager.query('INSERT INTO interviews(id,application_id,scheduled_by_user_id,starts_at,duration_minutes,interview_type,meeting_url,status) VALUES($1,$2,$3,$4,45,\'VIDEO\',$5,$6) ON CONFLICT (id) DO NOTHING', [id, appIds[appNo], userIds[3+companyNo], starts, 'https://meet.example/demo-session', status]);
        await manager.query('INSERT INTO interview_assignments(interview_id,interviewer_user_id,assigned_by_user_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [id,userIds[interviewerNo],userIds[3+companyNo]]);
        if (status === 'COMPLETED') { await manager.query('INSERT INTO interview_evaluations(interview_id,interviewer_user_id,overall_score,feedback) VALUES($1,$2,4,$3) ON CONFLICT (interview_id,interviewer_user_id) DO NOTHING', [id,userIds[interviewerNo],'Shared local demonstration evaluation: clear communication and relevant examples.']); evaluationIds.push(id); }
      }
      const demoSkills = [[0,'React'],[0,'TypeScript'],[1,'PostgreSQL'],[2,'Figma']] as const;
      for (const [candidate, name] of demoSkills) await manager.query('INSERT INTO candidate_skill(candidate_profile_id,skill_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [profileIds[candidate],skillIds.get(name)]);
      const check = await manager.query('SELECT (SELECT count(*)::int FROM users WHERE id=ANY($1::uuid[])) users,(SELECT count(*)::int FROM jobs WHERE id=ANY($2::uuid[])) jobs,(SELECT count(*)::int FROM applications WHERE id=ANY($3::uuid[])) applications,(SELECT count(*)::int FROM interviews WHERE id=ANY($4::uuid[])) interviews,(SELECT count(*)::int FROM interview_evaluations WHERE interview_id=ANY($5::uuid[])) evaluations', [userIds,jobIds,appIds,interviewSpecs.map((_,i)=>`${reservedPrefix}${40+i}`),evaluationIds]);
      const related = await manager.query('SELECT (SELECT count(*)::int FROM company_memberships WHERE company_id=ANY($1::uuid[])) memberships,(SELECT count(*)::int FROM application_stage_history WHERE application_id=ANY($2::uuid[])) history,(SELECT count(*)::int FROM interview_assignments WHERE interview_id=ANY($3::uuid[])) assignments', [[`${reservedPrefix}10`,`${reservedPrefix}11`],appIds,interviewSpecs.map((_,i)=>`${reservedPrefix}${40+i}`)]);
      if (check[0].users !== 7 || check[0].jobs !== 3 || check[0].applications !== 6 || check[0].interviews !== 4 || check[0].evaluations !== 2 || related[0].memberships !== 2 || related[0].assignments !== 4) throw new Error('Seed verification failed; transaction rolled back.');
    });
    console.log('Shared demo seed completed successfully.');
  } finally { passwords.fill(''); if (dataSource.isInitialized) await dataSource.destroy(); }
}

function readHidden(prompt: string): string {
  const script = [
    '$secure = Read-Host -Prompt $env:HIREFLOW_PASSWORD_PROMPT -AsSecureString',
    '$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)',
    'try {',
    '  [Console]::Out.WriteLine([Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer))',
    '}',
    'finally {',
    '  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)',
    '  $secure.Dispose()',
    '}',
  ].join('\r\n');
  const encodedScript = Buffer.from(script, 'utf16le').toString('base64');
  const result = spawnSync('powershell.exe', ['-NoLogo', '-NoProfile', '-EncodedCommand', encodedScript], {
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, HIREFLOW_PASSWORD_PROMPT: prompt },
    windowsHide: false,
  });
  if (result.error) {
    const error = result.error as NodeJS.ErrnoException;
    throw new Error(`Could not start hidden password prompt (${error.code ?? error.name}).`);
  }
  if (result.status !== 0) {
    const diagnostic = typeof result.stderr === 'string' ? result.stderr.trim().slice(0, 500) : '';
    const detail = diagnostic ? ` PowerShell reported: ${diagnostic}` : '';
    throw new Error(result.signal
      ? `Hidden password prompt was interrupted (${result.signal}).${detail}`
      : `Hidden password prompt exited with status ${result.status ?? 'unknown'}.${detail}`);
  }
  if (typeof result.stdout !== 'string' || result.stdout.length === 0) throw new Error('Hidden password prompt returned no input.');
  const password = result.stdout.replace(/[\r\n]+$/, '');
  if (!password.length) throw new Error('Hidden password prompt returned an empty value.');
  return password;
}

void main().catch((error) => { console.error(error instanceof Error ? error.message : 'Shared demo seed failed.'); process.exitCode = 1; });
