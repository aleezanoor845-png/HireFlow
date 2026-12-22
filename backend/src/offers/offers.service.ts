import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { OfferLetter } from './entities/offer-letter.entity';

function karachiDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
const expiredOfferStatus = "CASE WHEN offer.status = 'PENDING' AND offer.expiresAt < CAST(:today AS date) THEN 'EXPIRED' ELSE offer.status END";

@Injectable()
export class OffersService {
  constructor(@InjectRepository(OfferLetter) private readonly offers: Repository<OfferLetter>, @InjectDataSource() private readonly dataSource: DataSource) {}

  listForCandidate(userId: string) {
    return this.offers.createQueryBuilder('offer')
      .innerJoin('applications', 'application', 'application.id = offer.applicationId')
      .innerJoin('candidate_profile', 'profile', 'profile.id = application.candidateProfileId')
      .where('profile.userId = :userId', { userId })
      .setParameter('today', karachiDate())
      .select(['offer.id AS id', 'offer.applicationId AS "applicationId"', 'offer.candidateName AS "candidateName"', 'offer.companyName AS "companyName"', 'offer.jobTitle AS "jobTitle"', 'offer.offerDate AS "offerDate"', 'offer.letterText AS "letterText"', 'offer.generatedAt AS "generatedAt"', 'offer.candidateViewedAt AS "candidateViewedAt"', `${expiredOfferStatus} AS status`, 'offer.compensationDetails AS "compensationDetails"', 'offer.employmentType AS "employmentType"', 'offer.proposedStartDate AS "proposedStartDate"', 'offer.expiresAt AS "expiresAt"', 'offer.additionalDetails AS "additionalDetails"', 'offer.respondedAt AS "respondedAt"'])
      .orderBy('offer.generatedAt', 'DESC').getRawMany();
  }

  listForCompany(userId: string, companyId: string) {
    return this.offers.createQueryBuilder('offer')
      .innerJoin('applications', 'application', 'application.id = offer.applicationId')
      .innerJoin('jobs', 'job', 'job.id = application.jobId')
      .innerJoin('company_memberships', 'membership', 'membership.company_id = job.company_id AND membership.user_id = :userId', { userId })
      .where('job.company_id = :companyId', { companyId })
      .setParameter('today', karachiDate())
      .select(['offer.id AS id', 'offer.applicationId AS "applicationId"', 'offer.candidateName AS "candidateName"', 'offer.jobTitle AS "jobTitle"', `${expiredOfferStatus} AS status`, 'offer.offerDate AS "offerDate"', 'offer.expiresAt AS "expiresAt"', 'offer.respondedAt AS "respondedAt"', 'offer.compensationDetails AS "compensationDetails"', `(SELECT COALESCE(json_agg(json_build_object('status', h.new_status, 'previousStatus', h.previous_status, 'changedBy', u.full_name, 'note', h.note, 'createdAt', h.created_at) ORDER BY h.created_at), '[]'::json) FROM offer_status_history h JOIN users u ON u.id = h.changed_by_user_id WHERE h.offer_id = offer.id) AS history`])
      .orderBy('offer.generatedAt', 'DESC').getRawMany();
  }

  async acknowledge(userId: string, offerId: string) {
    const result = await this.offers.query(`UPDATE offer_letters offer
      SET candidate_viewed_at = COALESCE(candidate_viewed_at, CURRENT_TIMESTAMP)
      WHERE offer.id = $1 AND EXISTS (
        SELECT 1 FROM applications application
        INNER JOIN candidate_profile profile ON profile.id = application.candidate_profile_id
        WHERE application.id = offer.application_id AND profile.user_id = $2
      ) RETURNING id, candidate_viewed_at AS "candidateViewedAt"`, [offerId, userId]);
    if (!result.length) throw new NotFoundException('Offer not found for this candidate.');
    return result[0];
  }

  async respond(userId: string, offerId: string, status: 'ACCEPTED' | 'REJECTED') {
    return this.dataSource.transaction(async (manager) => {
      const offers = manager.getRepository(OfferLetter);
      const offer = await offers.createQueryBuilder('offer').innerJoin('applications', 'application', 'application.id = offer.applicationId')
        .innerJoin('candidate_profile', 'profile', 'profile.id = application.candidateProfileId')
        .where('offer.id = :offerId AND profile.userId = :userId', { offerId, userId }).setLock('pessimistic_write').getOne();
      if (!offer) throw new NotFoundException('Offer not found for this candidate.');
      if (offer.status !== 'PENDING') throw new ConflictException('This offer is no longer awaiting a response.');
      if (offer.expiresAt && offer.expiresAt < karachiDate()) {
        offer.status = 'EXPIRED';
        await offers.save(offer);
        await manager.query('INSERT INTO offer_status_history (offer_id, changed_by_user_id, previous_status, new_status, note) VALUES ($1,$2,$3,$4,$5)', [offer.id, userId, 'PENDING', 'EXPIRED', 'Offer expiry date passed.']);
        return { id: offer.id, status: 'EXPIRED' };
      }
      offer.status = status;
      offer.respondedAt = new Date();
      await offers.save(offer);
      await manager.query('INSERT INTO offer_status_history (offer_id, changed_by_user_id, previous_status, new_status) VALUES ($1,$2,$3,$4)', [offer.id, userId, 'PENDING', status]);
      await manager.query(`INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, reference_type, reference_id, dedupe_key)
        SELECT membership.user_id, 'OFFER', 'OFFER_RESPONSE', 'Candidate responded to an offer', 'A candidate has responded to an offer.', 'OFFER', $1::uuid, 'offer-response:' || ($1::uuid)::text
        FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_memberships membership ON membership.company_id = j.company_id
        JOIN users recruiter ON recruiter.id = membership.user_id AND recruiter.role = 'RECRUITER' AND recruiter.status = 'ACTIVE'
        WHERE a.id = $2 ON CONFLICT DO NOTHING`, [offer.id, offer.applicationId]);
      return { id: offer.id, status, respondedAt: offer.respondedAt };
    });
  }

  async withdrawForCompany(userId: string, companyId: string, offerId: string) {
    return this.dataSource.transaction(async (manager) => {
      const rows = await manager.query(`UPDATE offer_letters offer SET status = 'WITHDRAWN', responded_at = CURRENT_TIMESTAMP
        WHERE offer.id = $1 AND offer.status = 'PENDING' AND (offer.expires_at IS NULL OR offer.expires_at >= $4::date) AND EXISTS (
          SELECT 1 FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_memberships m ON m.company_id = j.company_id
          WHERE a.id = offer.application_id AND j.company_id = $2 AND m.user_id = $3
        ) RETURNING offer.id, offer.application_id AS "applicationId"`, [offerId, companyId, userId, karachiDate()]);
      if (!rows.length) throw new NotFoundException('Pending offer not found for this company.');
      await manager.query("INSERT INTO offer_status_history (offer_id, changed_by_user_id, previous_status, new_status) VALUES ($1,$2,'PENDING','WITHDRAWN')", [offerId, userId]);
      await manager.query(`INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, reference_type, reference_id, dedupe_key)
        SELECT profile.user_id, 'OFFER', 'OFFER_WITHDRAWN', 'Offer withdrawn', 'The hiring team has withdrawn this offer.', 'OFFER', $1::uuid, 'offer-withdrawn:' || ($1::uuid)::text
        FROM applications a JOIN candidate_profile profile ON profile.id = a.candidate_profile_id WHERE a.id = $2 ON CONFLICT DO NOTHING`, [offerId, rows[0].applicationId]);
      return { id: offerId, status: 'WITHDRAWN' };
    });
  }
}
