import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'candidate_skill' })
export class CandidateSkill {
  @PrimaryColumn({ name: 'candidate_profile_id', type: 'uuid' })
  candidateProfileId!: string;

  // Scalar FK target is the shared Skill table; its canonical entity is not duplicated here.
  @PrimaryColumn({ name: 'skill_id', type: 'uuid' })
  skillId!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
