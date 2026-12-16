import type { Output } from '../registry/registry.types';
import { substitute } from './substitute';

describe('substitute', () => {
  const outputs = new Map<string, Output>([
    ['trigger', { title: 'Login bug', count: 3 }],
    ['node_2', { file_id: 'abc' }],
  ]);

  it('replaces references to earlier nodes', () => {
    expect(
      substitute(
        '{{trigger.title}} x{{ trigger.count }}: {{node_2.file_id}}',
        outputs,
      ),
    ).toBe('Login bug x3: abc');
  });

  it('keeps text without references as is', () => {
    expect(substitute('Hello', outputs)).toBe('Hello');
  });

  it('throws when the node or the key is missing', () => {
    expect(() => substitute('{{other.title}}', outputs)).toThrow(
      'Missing value',
    );
    expect(() => substitute('{{trigger.nope}}', outputs)).toThrow(
      'Missing value',
    );
  });

  it('never reaches JavaScript internals or runs code', () => {
    expect(() => substitute('{{trigger.constructor}}', outputs)).toThrow(
      'Missing value',
    );
    expect(substitute('{{constructor}}', outputs)).toBe('{{constructor}}');
    expect(substitute('{{1+1}}', outputs)).toBe('{{1+1}}');
  });

  it('does not substitute inside a substituted value', () => {
    const evil = new Map<string, Output>([
      ['trigger', { title: '{{trigger.secret}}', secret: 'hidden' }],
    ]);
    expect(substitute('{{trigger.title}}', evil)).toBe('{{trigger.secret}}');
  });
});
