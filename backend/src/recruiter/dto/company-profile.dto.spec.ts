import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCompanyDto } from './create-company.dto';
import { UpdateCompanyDto } from './update-company.dto';

describe('company profile location and description validation', () => {
  it.each([CreateCompanyDto, UpdateCompanyDto])('rejects number-only location and placeholder description for %p', async (Dto) => {
    const instance = plainToInstance(Dto, {
      name: 'Aurora Studio',
      location: '12',
      description: 'm'.repeat(80),
    });
    const errors = await validate(instance);
    expect(errors.map((error) => error.property)).toEqual(expect.arrayContaining(['location', 'description']));
  });

  it('accepts an international city or region and useful company detail', async () => {
    const instance = plainToInstance(UpdateCompanyDto, {
      location: 'H-11, Islamabad',
      description: 'Aurora Studio creates thoughtful skincare products for customers across the region.',
    });
    expect(await validate(instance)).toHaveLength(0);
  });
});
