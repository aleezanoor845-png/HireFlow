import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

export type CompanyMembershipRole = 'OWNER' | 'RECRUITER' | 'HIRING_MANAGER';

@Entity({ name: 'company_memberships' })
export class CompanyMembership {
  @PrimaryColumn({ name: 'company_id', type: 'uuid' })
  companyId!: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'membership_role', type: 'varchar', length: 24, default: 'RECRUITER' })
  membershipRole!: CompanyMembershipRole;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
