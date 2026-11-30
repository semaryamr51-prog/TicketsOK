import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import YAML from 'yaml';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const specification = new URL('../../docs/api-contract/openapi.yaml', import.meta.url);

test('OpenAPI passes semantic validation and documents every implemented route', async () => {
  const document = YAML.parse(await readFile(specification, 'utf8'));
  await SwaggerParser.validate(structuredClone(document));
  const implemented = [];
  for (const [path, prefix] of [
    ['auth/router.js', '/api/auth'], ['events/router.js', '/api'], ['discovery/router.js', '/api'],
    ['booking/router.js', '/api'], ['qr/router.js', '/api'], ['feedback-ai/router.js', '/api'],
  ]) {
    const source = await readFile(new URL(`../src/modules/${path}`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/\w+Router\.(get|post|patch)\(\s*['"]([^'"]+)['"]/g)) implemented.push(`${match[1]} ${prefix}${match[2].replace(/:(\w+)/g, '{$1}')}`);
  }
  implemented.push('get /api/health');
  const documented = Object.entries(document.paths).flatMap(([path, operations]) => Object.keys(operations).filter((method) => ['get', 'post', 'patch'].includes(method)).map((method) => `${method} ${path}`));
  assert.deepEqual(implemented.sort(), documented.sort());
});

test('documented JSON examples conform to their API schemas', async () => {
  const examples = await readFile(new URL('../../docs/api-contract/EXAMPLES.md', import.meta.url), 'utf8');
  const payloads = Array.from(examples.matchAll(/```json\n([\s\S]*?)\n```/g), (match) => JSON.parse(match[1]));
  const document = YAML.parse(await readFile(specification, 'utf8'));
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const names = ['RegisterInput', 'AuthResult', 'LoginInput', 'EventCreateInput', 'TicketTypeInput', null, 'BookingInput', 'Booking', 'CheckInInput', 'RatingInput', 'CommentInput', 'FlagRequestInput', 'FlagRequestInput', 'Summary', 'Error'];
  assert.equal(payloads.length, names.length);
  for (let index = 0; index < names.length; index += 1) {
    const schema = names[index] ? { $ref: `#/components/schemas/${names[index]}` } : { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Event' } } } };
    const validate = ajv.compile({ ...schema, components: document.components });
    assert.ok(validate(payloads[index]), `Example ${index}: ${JSON.stringify(validate.errors)}`);
  }
  assert.ok(!examples.includes('INSUFFICIENT_CAPACITY'));
  assert.ok(examples.includes('UTC calendar day'));
});

test('flag request schemas make explanations optional only for organizer no-show reports', async () => {
  const document = YAML.parse(await readFile(specification, 'utf8'));
  const ajv = new Ajv({ strict: false, allErrors: true });
  const validate = ajv.compile({ $ref: '#/components/schemas/FlagRequestInput', components: document.components });
  const noShow = { eventId: '68ae00000000000000000011', reportedUserId: '68ae00000000000000000002', direction: 'organizer_to_attendee', reason: 'no_show' };
  for (const details of [undefined, '', '  ', 'Optional explanation']) assert.equal(validate({ ...noShow, ...(details === undefined ? {} : { details }) }), true);
  for (const details of [null, 1, 'x'.repeat(1201)]) assert.equal(validate({ ...noShow, details }), false);
  const attendee = { ...noShow, direction: 'attendee_to_organizer', reason: 'misrepresented_event' };
  for (const details of [undefined, '', '  ', null]) assert.equal(validate({ ...attendee, ...(details === undefined ? {} : { details }) }), false);
  assert.equal(validate({ ...attendee, details: 'Required explanation' }), true);
  assert.equal(validate({ ...noShow, reason: 'misrepresented_event' }), false);
  assert.equal(validate({ ...attendee, reason: 'no_show', details: 'Explanation' }), false);
});
