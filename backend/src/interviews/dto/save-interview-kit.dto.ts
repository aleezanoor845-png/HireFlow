import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

class KitQuestionDto {
  @IsString() @MinLength(5) @MaxLength(1000) text!: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsString() @MaxLength(1000) guidance?: string;
}
class KitCriterionDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsBoolean() required!: boolean;
}
export class SaveInterviewKitDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) roundLabel!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => KitQuestionDto) questions!: KitQuestionDto[];
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => KitCriterionDto) criteria!: KitCriterionDto[];
  @IsOptional() @IsBoolean() active?: boolean;
}
