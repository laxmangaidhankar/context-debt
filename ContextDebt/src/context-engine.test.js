const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeIssue } = require('./context-engine');

function issue(type, fields) {
    return {
        key: 'CTX-1',
        fields: {
            summary: 'Implement a useful dashboard for teams',
            description: '',
            issuetype: { name: type },
            priority: { name: 'Medium' },
            assignee: { displayName: 'Alex' },
            ...fields
        }
    };
}

test('scores empty descriptions as incomplete and provides a concrete recommendation', () => {
    const result = analyzeIssue(issue('Story', {}));
    assert.ok(result.debt > 0);
    assert.ok(result.missing.some((item) => item.category === 'description' && item.suggestion));
    assert.equal(result.risk, 'High');
});

test('applies reproduction-step checks to bugs but not unrelated issue types', () => {
    const bug = analyzeIssue(issue('Bug', { description: 'A detailed report that does not explain how to reproduce the issue.' }));
    const task = analyzeIssue(issue('Task', { description: 'A detailed task description with enough words to pass the length check.' }));
    assert.ok(bug.missing.some((item) => item.category === 'reproduction-steps'));
    assert.ok(!task.checks.some((item) => item.category === 'reproduction-steps'));
});

test('flags a dependency only when issue text signals one', () => {
    const independent = analyzeIssue(issue('Task', { description: 'A sufficiently long description with no dependency information or blocker wording.' }));
    const dependent = analyzeIssue(issue('Task', { description: 'This work depends on CTX-2. It needs to be completed before the rollout.' }));
    assert.ok(!independent.checks.some((item) => item.category === 'dependencies'));
    assert.ok(dependent.missing.some((item) => item.category === 'dependencies'));
});

test('checks due dates only when issue text establishes a deadline', () => {
    const noDeadline = analyzeIssue(issue('Task', { description: 'A complete task description with no specific delivery deadline mentioned.' }));
    const deadline = analyzeIssue(issue('Task', { description: 'A complete task description. The release date is confirmed for this change.' }));
    assert.ok(!noDeadline.checks.some((item) => item.category === 'due-date'));
    assert.ok(deadline.missing.some((item) => item.category === 'due-date'));
});

test('recognizes Atlassian document-format description text', () => {
    const result = analyzeIssue(issue('Task', {
        description: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'This is a description with enough detail to explain a feature request.' }] }]
        }
    }));
    assert.equal(result.missing.some((item) => item.category === 'description'), false);
});
