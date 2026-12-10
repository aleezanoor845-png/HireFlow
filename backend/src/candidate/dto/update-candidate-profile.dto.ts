import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min, Validate, ValidateIf, ValidatorConstraint, type ValidationArguments, type ValidatorConstraintInterface } from 'class-validator';
import { isMeaningfulProfileText, isValidCandidatePhone, isValidProfileUrl, normalizeOptionalText, normalizeRequiredText } from '../validation/candidate-profile-validation';

@ValidatorConstraint({ name: 'meaningfulCandidateText', async: false })
class MeaningfulCandidateTextConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    return isMeaningfulProfileText(value, args.constraints[0] as 'title' | 'location' | 'summary');
  }

  defaultMessage(args: ValidationArguments) {
    const field = args.constraints[0];
    if (field === 'summary') return 'Write at least 20 characters in readable sentences; avoid symbol-only, repeated, or random text.';
    if (field === 'location') return 'Enter a place name such as a city, region, or country, not numbers or symbols.';
    return 'Enter a readable professional title, such as a role or profession.';
  }
}

@ValidatorConstraint({ name: 'candidatePhone', async: false })
class CandidatePhoneConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) { return isValidCandidatePhone(value); }
  defaultMessage() { return 'Enter a valid phone number with 7 to 15 digits and its country code when needed.'; }
}

@ValidatorConstraint({ name: 'candidateProfileUrl', async: false })
class CandidateProfileUrlConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    return isValidProfileUrl(value, args.constraints[0] === true);
  }

  defaultMessage(args: ValidationArguments) {
    return args.constraints[0] === true
      ? 'Enter a LinkedIn profile URL, such as https://www.linkedin.com/in/your-name.'
      : 'Enter a complete website URL beginning with http:// or https://.';
  }
}

export class UpdateCandidateProfileDto {
  @Transform(({ value }) => normalizeRequiredText(value))
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(120)
  @Validate(MeaningfulCandidateTextConstraint, ['title'])
  currentTitle?: string | null;

  @Transform(({ value }) => normalizeRequiredText(value))
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(160)
  @Validate(MeaningfulCandidateTextConstraint, ['location'])
  location?: string | null;

  @Transform(({ value }) => normalizeOptionalText(value))
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Validate(CandidatePhoneConstraint)
  phoneNumber?: string | null;

  @Transform(({ value }) => normalizeRequiredText(value))
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  @Validate(MeaningfulCandidateTextConstraint, ['summary'])
  professionalSummary?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(60)
  yearsExperience?: number | null;

  @Transform(({ value }) => normalizeOptionalText(value))
  @IsOptional()
  @IsString()
  @MaxLength(400)
  @Validate(CandidateProfileUrlConstraint, [true])
  linkedinUrl?: string | null;

  @Transform(({ value }) => normalizeOptionalText(value))
  @IsOptional()
  @IsString()
  @MaxLength(400)
  @Validate(CandidateProfileUrlConstraint, [false])
  portfolioUrl?: string | null;
}
