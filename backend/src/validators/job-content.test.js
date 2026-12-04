const test = require('node:test');
const assert = require('node:assert/strict');
const { job, jobDraft } = require('./schemas');
const { rankRelated } = require('../services/job.service');
const base = (extra = {}) => ({ title: 'Recruitment notice', organization: 'Public Board', ...extra });

test('draft jobs accept an empty document without title or organization while complete-job schema stays strict', () => {
  assert.equal(jobDraft.safeParse({ contentDocument: [] }).success, true);
  assert.equal(jobDraft.safeParse({ contentDocument: [], title: '', organization: '' }).success, true);
  assert.equal(job.safeParse({ contentDocument: [] }).success, false);
});
test('free-form document content accepts semantic blocks and safe formatting',()=>{
  const contentDocument=[{type:'h1',attrs:{id:'heading-sbi-so-2026'},content:[{type:'strong',text:'SBI SO Recruitment 2026'}]},{type:'p',content:[{type:'span',text:'Apply at '},{type:'a',attrs:{href:'https://example.gov/apply'},content:[{type:'span',text:'official website'}]}]},{type:'ul',content:[{type:'li',content:[{type:'span',text:'Manager'}]}]},{type:'table',content:[{type:'tbody',content:[{type:'tr',content:[{type:'th',content:[{type:'span',text:'Post'}]},{type:'th',content:[{type:'span',text:'Vacancies'}]}]},{type:'tr',content:[{type:'td',content:[{type:'span',text:'Manager'}]},{type:'td',content:[{type:'span',text:'20'}]}]}]}]}];
  assert.equal(job.safeParse(base({contentDocument})).success,true);
});
test('free-form documents reject unsafe URLs, executable tags, and unbounded text',()=>{
  assert.equal(job.safeParse(base({contentDocument:[{type:'a',attrs:{href:'javascript:alert(1)'}}]})).success,false);
  assert.equal(job.safeParse(base({contentDocument:[{type:'script',text:'alert(1)'}]})).success,false);
  assert.equal(job.safeParse(base({contentDocument:[{type:'p',text:'x'.repeat(20001)}]})).success,false);
  assert.equal(job.safeParse(base({contentDocument:[{type:'table',content:[{type:'tbody',content:[{type:'tr',content:[{type:'td'}]},{type:'tr',content:[{type:'td'},{type:'td'}]}]}]}]})).success,false);
});
test('related ranking returns at most three published matches and excludes the current job', () => {
  const current={_id:'current',board:'b1',category:'exam',organization:'Org',tags:['clerk']};
  const candidates=[
    {_id:'current',status:'PUBLISHED',board:'b1'},
    {_id:'draft',status:'DRAFT',board:'b1'},
    {_id:'same-board',status:'PUBLISHED',board:'b1'},
    {_id:'same-category',status:'PUBLISHED',category:'exam'},
    {_id:'same-tags',status:'PUBLISHED',tags:['clerk']},
    {_id:'other',status:'PUBLISHED',organization:'Elsewhere'},
  ];
  const results=rankRelated(current,candidates,3);
  assert.deepEqual(results.map(item=>item._id),['same-board','same-category','same-tags']);
  assert.equal(results.some(item=>item._id==='current'),false);
  assert.equal(results.length<=3,true);
});
test('v2 paste-editor job validates with nullable dates, posts and article', () => {
  const result = job.safeParse(base({
    formatVersion: 2, advertisementNumber: '01/2026', feeLastDate: '2026-12-31', applicationDeadline: null, examDate: null,
    vacancyCount: 153, article: '## Overview\nText', articleData: { title: 'X' },
    posts: [{ name: 'Staff Nurse', vacancies: 40, age: { min: 21, max: 40, cutoffDate: '2026-01-01' }, relaxationYears: { SC: 5, ST: 5, OBC: 3, EWS: null, PwD: 10, ExServicemen: null }, qualification: { level: 'DIPLOMA', detail: 'GNM' }, gender: 'any', domicileRequired: 'West Bengal', otherConditions: ['Registered with WBNC'] }],
  }));
  assert.equal(result.success, true, JSON.stringify(result.error?.issues));
  assert.equal(result.data.applicationDeadline, null);
  assert.equal(job.safeParse(base({ posts: [{ name: 'X', qualification: { level: 'graduate' } }] })).success, false);
});

test('removed v1 job fields are rejected so old editors cannot write them', () => {
  for (const field of [{ importantDates: [] }, { contentTranslations: {} }, { contentBlocks: [] }, { salary: '1' }])
    assert.equal(jobDraft.safeParse(field).success, false, Object.keys(field)[0]);
  assert.equal(job.safeParse(base({ contentDocument: [{ type: 'span', text: 'x', translationKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] })).success, false);
});

test('empty optional links from the editor validate instead of crashing', () => {
  for (const schema of [job, jobDraft]) {
    assert.equal(schema.safeParse(base({ howToApplyYoutubeUrl: '', officialApplyUrl: '', syllabusResources: [] })).success, true);
    assert.equal(schema.safeParse(base({ howToApplyYoutubeUrl: 'https://youtu.be/abc' })).success, true);
    assert.equal(schema.safeParse(base({ howToApplyYoutubeUrl: 'https://vimeo.com/1' })).success, false);
    assert.equal(schema.safeParse(base({ howToApplyYoutubeUrl: 'not a url' })).success, false);
    assert.equal(schema.safeParse(base({ contentDocument: [{ type: 'a', attrs: { href: 'nope' } }] })).success, false);
  }
});
