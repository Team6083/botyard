import { expect, it } from 'vitest';
import { personName, subjectName } from './personName';

it('builds the name from the current claims, not from the recorded name', () => {
  expect(personName({ name: '怡君 林', profile: { name: '怡君 林', given_name: '怡君', family_name: '林' } })).toBe('林怡君');
  expect(personName({ name: 'Ada Admin', profile: { given_name: 'Ada', family_name: 'Admin', nickname: 'Countess', name_preference: 'nickname' } })).toBe('Countess');
  expect(personName({ name: 'Old', profile: { name: 'New' } })).toBe('New');
});
it('falls back to the recorded name', () => {
  expect(personName({ name: 'Ada' })).toBe('Ada');
  expect(personName({ name: 'Ada', profile: { name_preference: 'nickname' } })).toBe('Ada');
});
it('shows a group or role as it is written', () => {
  expect(subjectName({ subjectDisplay: '/robotics/mech' })).toBe('/robotics/mech');
  expect(subjectName({ subjectDisplay: '怡君 林', subjectProfile: { given_name: '怡君', family_name: '林' } })).toBe('林怡君');
});
