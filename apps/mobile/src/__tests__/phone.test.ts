import { contactFieldIssues, normalizeCambodianPhone } from '@eco/validation';

describe('Cambodian phone numbers', () => {
  it.each([
    ['012345678', '012 345 678'],
    ['(096) 220-6431', '096 220 6431'],
    ['+855 12 000 111', '012 000 111'],
    ['855-12-345-678', '012 345 678'],
    ['០១២ ៣៤៥ ៦៧៨', '012 345 678'],
    ['+៨៥៥ ១២ ៣៤៥ ៦៧៨', '012 345 678'],
  ])('reads %s as %s', (input, out) => expect(normalizeCambodianPhone(input)).toBe(out));

  it.each(['12382402', '076-ECO-SOAP', '012 479 078 / 010 468 864', '+1 555 123 4567', '01234567', '0012345678'])('rejects %s', (input) =>
    expect(normalizeCambodianPhone(input)).toBeNull());

  it('flags only filled-in contact fields with a bad format', () => {
    expect(contactFieldIssues({ phone: '', email: 'a@b.co', website: 'example.com', facebook: 'facebook.com/x', telegram: '@greenshop' })).toEqual([]);
    expect(contactFieldIssues({ phone: '555-1234', email: 'nope', website: 'not a site', facebook: 'example.com/page', telegram: '@ab' })).toEqual(['phone', 'email', 'website', 'facebook', 'telegram']);
  });
});
