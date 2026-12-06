import { describe, expect, it } from 'vitest';
import { testPolicy } from '../../test/policy';
import { byteLength, parseGrade, validateApplication, validateRejectionReason } from './validation';

const range = testPolicy.tutoring;

describe('parseGrade', () => {
  it('accepts 15–20 with up to two decimals, and a decimal comma', () => {
    expect(parseGrade('17.5', range)).toBe(17.5);
    expect(parseGrade('17,25', range)).toBe(17.25);
    expect(parseGrade(' 20 ', range)).toBe(20);
    expect(parseGrade('15.00', range)).toBe(15);
  });

  it('rejects what the backend would reject', () => {
    expect(parseGrade('14.99', range)).toBeNull();
    expect(parseGrade('20.01', range)).toBeNull();
    expect(parseGrade('17.555', range)).toBeNull();
    expect(parseGrade('9', range)).toBeNull();
    expect(parseGrade('1e1', range)).toBeNull();
    expect(parseGrade('seventeen', range)).toBeNull();
    expect(parseGrade('', range)).toBeNull();
  });

  it('follows the range of the policy', () => {
    expect(parseGrade('15', { min_grade: 16, max_grade: 20 })).toBeNull();
    expect(validateApplication('15', 'Hi', { min_grade: 16, max_grade: 20 }).grade).toBe(
      'Enter a grade from 16 to 20 with at most two decimals, for example 18.',
    );
  });
});

describe('byteLength', () => {
  it('counts UTF-8 bytes like the backend', () => {
    expect(byteLength('abc')).toBe(3);
    expect(byteLength('é')).toBe(2);
    expect(byteLength('€')).toBe(3);
    expect(byteLength('😀')).toBe(4);
  });
});

describe('validateApplication', () => {
  it('requires a valid grade and a description', () => {
    expect(validateApplication('', '', range)).toEqual({
      grade: 'Enter your grade in this subject.',
      description: 'Tell the coordinator why you want to tutor this subject.',
    });
    expect(validateApplication('14', 'Hi', range).grade).toMatch(/from 15 to 20/);
    expect(validateApplication('18', '   ', range).description).toBeDefined();
    expect(validateApplication('18', 'I like helping.', range)).toEqual({});
  });

  it('limits the description to 4000 bytes, not characters', () => {
    expect(validateApplication('18', 'a'.repeat(4000), range).description).toBeUndefined();
    expect(validateApplication('18', 'a'.repeat(4001), range).description).toMatch(/too long/);
    expect(validateApplication('18', 'é'.repeat(2001), range).description).toMatch(/too long/);
  });
});

describe('validateRejectionReason', () => {
  it('requires 1–2000 bytes after trimming', () => {
    expect(validateRejectionReason('  ')).toMatch(/Give a reason/);
    expect(validateRejectionReason('Grade not confirmed.')).toBeUndefined();
    expect(validateRejectionReason('a'.repeat(2001))).toMatch(/too long/);
  });
});
