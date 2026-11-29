// Allergy check on the phone, run again after every AI scan.
import { test, equal, runAll } from './harness';
import { findAllergyMatches } from '../src/data/allergies';

test('amoxicillin is flagged for a penicillin allergy', () => equal(findAllergyMatches(['Augmentin 1g', 'amoxicilline', 'acide clavulanique'], ['penicillin'], '', 'fr'), ['Pénicilline']));
test('"sulfate" is not mistaken for a sulfonamide', () => equal(findAllergyMatches(['Ventoline', 'salbutamol sulfate'], ['sulfa'], '', 'fr'), []));
test('"période" is not mistaken for iodine', () => equal(findAllergyMatches(['Doliprane', 'pendant une période de 4 jours'], ['iodine'], '', 'fr'), []));
test('povidone iodine is flagged for an iodine allergy', () => equal(findAllergyMatches(['Bétadine', 'povidone iodée'], ['iodine'], '', 'fr'), ['Iode']));
test('ibuprofen is flagged for an NSAID allergy', () => equal(findAllergyMatches(['Advil 400', 'ibuprofène'], ['nsaid'], '', 'dj'), ['دوا الالتهاب (إيبوبروفين...)']));
test('a free-text allergy typed by the pharmacist is matched', () => equal(findAllergyMatches(['Kardegic'], [], 'kardegic', 'fr'), ['kardegic']));

export default runAll;
