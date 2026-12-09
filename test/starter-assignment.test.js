'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {formatStarterAssignment}=require('../src/starter-assignment');
const {makePage}=require('../src/page');

test('starter assignments are distinct and complete for a maximum-length goal',()=>{
  const goal='A'.repeat(4000),ideas=['Implement the export.','Write focused tests.'];
  const drafts=ideas.map(idea=>formatStarterAssignment(goal,idea,4000));
  assert.notEqual(drafts[0].text,drafts[1].text);
  for(const [i,draft] of drafts.entries()){
    assert.equal(draft.text.length,4000);
    assert.ok(draft.text.endsWith('…\n\nAssignment: '+ideas[i]));
    assert.equal(draft.shortened,true);
  }
});

test('short goals render exactly as before and the shared board loads the helper',()=>{
  assert.deepEqual(formatStarterAssignment('Build export.','Write tests.',4000),{
    text:'Project goal: Build export.\n\nAssignment: Write tests.',
    shortened:false
  });
  for(const browser of [true,false]){
    const {html}=makePage({browser});
    assert.match(html,/function formatStarterAssignment\(goal,idea,limit\)/);
    assert.doesNotMatch(html,/\{\{PLAN_HELPER\}\}/);
  }
});

test('a shortened goal does not split a UTF-16 surrogate pair',()=>{
  const idea='Write tests.';
  const draft=formatStarterAssignment('A😀B',idea,('Project goal: \n\nAssignment: '+idea).length+3);
  assert.equal(draft.text,'Project goal: A…\n\nAssignment: Write tests.');
});
