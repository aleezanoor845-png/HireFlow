import { IsUUID } from 'class-validator';

export class AddCandidateSkillDto {
  @IsUUID() skillId!: string;
}
