import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class UpdateQuestionTemplateDto {
  @IsOptional() @IsString() @MinLength(5) @MaxLength(1000) questionText?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) evaluationGuidance?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}
