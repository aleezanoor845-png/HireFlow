import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export function skillRequirementKey(item: unknown) {
  if (!item || typeof item !== 'object') return item;
  const value = item as Record<string, unknown>;
  return typeof value.skillId === 'string' ? value.skillId : typeof value.name === 'string' ? value.name.trim().toLocaleLowerCase() : item;
}

export class JobSkillRequirementDto {
  @IsOptional() @IsUUID('all') skillId?: string;
  @IsOptional() @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsInt() @Min(1) @Max(3) weight?: number;
}
