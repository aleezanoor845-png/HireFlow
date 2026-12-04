import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'job_required_skills' })
export class JobRequiredSkill {
  @PrimaryColumn({ name: 'job_id', type: 'uuid' })
  jobId!: string;

  @PrimaryColumn({ name: 'skill_id', type: 'uuid' })
  skillId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
