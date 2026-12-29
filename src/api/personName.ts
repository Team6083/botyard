import { memberDisplayName, type MemberNameProfile } from '@team6083/ui';
import type { components } from './part-numbers/schema';

/** The name claims every backend returns, in the same form. */
type NameProfile = components['schemas']['NameProfile'];

interface Person {
  /** The name when the record was written. */
  name: string;
  /** The current name claims, when the API knows them. */
  profile?: NameProfile;
}

/** The current name claims, with the recorded name where they have none. The API passes the claims on unchecked, so their types are wider. */
export const nameProfile = ({ name, profile }: Person) => ({ name, ...profile }) as MemberNameProfile;

/** The name to show for a person, the same as in their own account menu. */
export const personName = (person: Person) => memberDisplayName(nameProfile(person)) || person.name;

/** Who a binding is for: a person's name, or the group or role as it is written. */
export const subjectName = (b: { subjectDisplay: string; subjectProfile?: NameProfile }) =>
  b.subjectProfile ? personName({ name: b.subjectDisplay, profile: b.subjectProfile }) : b.subjectDisplay;
