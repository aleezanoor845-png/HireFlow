import { IsIn } from 'class-validator';

export class RecordInterviewAttendanceDto {
  @IsIn(['ATTENDED', 'NO_SHOW'])
  outcome!: 'ATTENDED' | 'NO_SHOW';
}
