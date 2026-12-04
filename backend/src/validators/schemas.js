const { z } = require('zod');
const qualificationTaxonomy = require('../data/qualification-taxonomy.json');
const jobTaxonomy = require('../data/job-taxonomy.json');
const indiaLocations = require('../data/india-locations.json');
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
const url = z.string().url().refine(value => { try { return ['https:','http:'].includes(new URL(value).protocol); } catch { return false; } }, 'URL must use HTTP or HTTPS').optional().or(z.literal(''));
const youtubeUrl = z.literal('').or(z.string().url().refine(value=>{try{const host=new URL(value).hostname.toLowerCase();return host==='youtu.be'||host==='youtube.com'||host.endsWith('.youtube.com');}catch{return false;}},'URL must belong to YouTube')).optional();
const register = z.object({ name: z.string().trim().min(1).max(100), email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(10).max(128), phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/).optional() }).strict();
const login = z.object({ email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(1).max(128) }).strict();
const profilePreferences = z.object({
  education: z.object({ level: z.enum(qualificationTaxonomy.levels.map(item=>item.id)).optional(), degrees: z.array(z.string().trim().max(100)).max(20).optional(), fields: z.array(z.enum(qualificationTaxonomy.fields)).max(20).optional(), graduationStatus: z.enum(['IN_PROGRESS','COMPLETED','NOT_APPLICABLE']).optional(), graduationYear: z.number().int().min(1950).max(new Date().getFullYear()+10).optional() }).strict().optional(),
  location: z.object({ state: z.string().max(100), district: z.string().max(100).optional() }).strict().optional(),
  eligibility: z.object({ gender: z.enum(['female','male','other']).nullable().optional(), reservation: z.enum(['General','OBC','SC','ST','EWS']).nullable().optional(), pwd: z.boolean().optional(), exServiceman: z.boolean().optional() }).strict().optional(),
  jobCategories: z.array(z.enum(jobTaxonomy.categories)).max(40).optional(), preferredBoards: z.array(z.enum(jobTaxonomy.boards)).max(20).optional()
}).strict().superRefine((value,ctx)=>{const education=value.education;if(education?.level&&education.degrees){const level=qualificationTaxonomy.levels.find(item=>item.id===education.level);education.degrees.forEach((degree,index)=>{if(!level.degrees.some(option=>option.toLowerCase()===degree.toLowerCase()))ctx.addIssue({code:z.ZodIssueCode.custom,path:['education','degrees',index],message:'Choose a degree available for the selected education level.'});});}const place=value.location;if(!place)return;const state=indiaLocations.states.find(item=>item.name.toLowerCase()===place.state.trim().toLowerCase());if(!state){ctx.addIssue({code:z.ZodIssueCode.custom,path:['location','state'],message:'Choose a listed Indian state or union territory.'});return;}if(place.district&&!state.districts.some(item=>item.toLowerCase()===place.district.trim().toLowerCase()))ctx.addIssue({code:z.ZodIssueCode.custom,path:['location','district'],message:'Choose a district in the selected state.'});});
const profile = z.object({ name: z.string().trim().min(1).max(100).optional(), profilePicture: url, dateOfBirth: z.coerce.date().max(new Date()).optional(), preferences: profilePreferences.optional(), education: z.string().max(100).optional(), location: z.string().max(100).optional(), preferredExams: z.array(z.string().max(80)).max(30).optional(), preferredJobCategories: z.array(z.string().max(80)).max(30).optional() }).strict();
const verifyEmail = z.object({ token: z.string().min(32).max(256) }).strict();
const forgotPassword = z.object({ email: z.string().email().transform(v=>v.toLowerCase()) }).strict();
const resetPassword = z.object({ token: z.string().min(32).max(256), password: z.string().min(10).max(128) }).strict();
const changePassword = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(10).max(128), confirmPassword: z.string().min(10).max(128) }).strict().superRefine((value, ctx) => { if (value.newPassword !== value.confirmPassword) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Passwords do not match.' }); });
const sendOtp = z.object({ phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/) }).strict();
const verifyOtp = z.object({ phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/), code: z.string().regex(/^\d{4,10}$/), name: z.string().max(100).optional() }).strict();
const phoneLogin = z.object({ phoneNumber: z.string().regex(/^\+[1-9]\d{7,14}$/), password: z.string().min(1).max(128) }).strict();
const nullableDate = z.null().or(z.coerce.date()).optional();
const shortText = (max=500) => z.string().max(max);
const relaxationYears = z.number().min(0).max(30).nullable().optional();
const jobPost = z.object({
  _id: id.optional(), name: shortText(200).refine(value => value.trim().length > 0, 'Each post needs a name.'), vacancies: z.number().int().nonnegative().nullable().optional(),
  age: z.object({ min: z.number().min(0).max(120).nullable().optional(), max: z.number().min(0).max(120).nullable().optional(), cutoffDate: nullableDate }).strict().optional(),
  relaxationYears: z.object({ OBC: relaxationYears, SC: relaxationYears, ST: relaxationYears, EWS: relaxationYears, PwD: relaxationYears, ExServicemen: relaxationYears }).strict().optional(),
  qualification: z.object({ level: z.enum(qualificationTaxonomy.levels.map(item => item.id)).nullable().optional(), detail: shortText(2000).nullable().optional() }).strict().optional(),
  gender: z.enum(['any','male','female']).nullable().optional(), domicileRequired: shortText(120).nullable().optional(), otherConditions: z.array(shortText(1000)).max(50).optional(),
}).strict();
const documentNode = z.lazy(() => z.object({
  type: z.enum(['p','h1','h2','h3','ul','ol','li','table','thead','tbody','tr','th','td','blockquote','hr','strong','em','u','s','a','span','div','br']),
  text: z.string().max(20000).optional(),
  attrs: z.object({ id:z.string().regex(/^heading-[a-z0-9-]{1,80}$/).optional(), href:z.string().url().refine(value=>{try{return ['http:','https:'].includes(new URL(value).protocol);}catch{return false;}},'URL must use HTTP or HTTPS').optional(), align:z.enum(['left','center','right']).optional() }).strict().optional(),
  content: z.array(documentNode).max(500).optional(),
}).strict());
const documentNodes = z.array(documentNode).max(2000).superRefine((nodes,ctx)=>{
  let size=0,count=0;
  const inspect=(items,parent='',depth=0,tableState=null,path=[])=>items.forEach((item,index)=>{
    const here=[...path,index];size+=(item.text||'').length;count++;
    if(depth>40)ctx.addIssue({code:z.ZodIssueCode.custom,path:here,message:'Document nesting is too deep.'});
    const allowed={table:['thead','tbody','tr'],thead:['tr'],tbody:['tr'],tr:['th','td'],ul:['li'],ol:['li']};
    if(allowed[parent]&&!allowed[parent].includes(item.type))ctx.addIssue({code:z.ZodIssueCode.custom,path:here,message:`Invalid ${parent} structure.`});
    if(item.type==='table')tableState={width:null};
    if(item.type==='tr'&&tableState){const width=item.content?.length||0;if(tableState.width!=null&&tableState.width!==width)ctx.addIssue({code:z.ZodIssueCode.custom,path:here,message:'Every table row must have the same number of cells.'});tableState.width=width;}
    if(item.content)inspect(item.content,item.type,depth+1,tableState,here);
  });
  inspect(nodes);if(size>500000)ctx.addIssue({code:z.ZodIssueCode.custom,message:'Document text exceeds 500,000 characters.'});if(count>10000)ctx.addIssue({code:z.ZodIssueCode.custom,message:'Document contains too many nested nodes.'});
});
const jobBase = z.object({
  formatVersion: z.literal(2).optional(),
  title: z.string().trim().min(2).max(200), organization: z.string().trim().min(1).max(200), board: id.optional().or(z.literal('')), category: z.string().max(80).optional(), tags: z.array(z.string().max(80)).max(50).optional(),
  location: z.string().max(200).optional(), advertisementNumber: z.string().max(120).optional(), description: z.string().max(20000).optional(), vacancyCount: z.number().int().nonnegative().nullable().optional(),
  applicationStartDate: nullableDate, applicationDeadline: nullableDate, feeLastDate: nullableDate, examDate: nullableDate,
  qualification: z.string().max(500).optional(), ageMin: z.number().min(0).max(120).nullable().optional(), ageMax: z.number().min(0).max(120).nullable().optional(), ageCutoffDate: nullableDate,
  posts: z.array(jobPost).max(100).optional(),
  officialWebsite: url, officialNotificationUrl: url, officialApplyUrl: url, howToApplyYoutubeUrl: youtubeUrl, sourceUrl: url,
  article: z.string().max(100000).optional(), articleData: z.record(z.unknown()).refine(value => JSON.stringify(value).length <= 100000, 'Job data is too large.').optional(), contentDocument: documentNodes.optional(),
  syllabusResources:z.array(id).max(100).optional(),pyqResources:z.array(id).max(100).optional(),studyResources:z.array(id).max(100).optional(),mockTestResources:z.array(id).max(100).optional(),otherResources:z.array(id).max(100).optional(),
}).strict();
const job = jobBase;
const jobDraft = jobBase.extend({
  title: z.string().trim().max(200).optional(),
  organization: z.string().trim().max(200).optional(),
});
const application = z.object({ job: id, status: z.enum(['NOT_APPLIED','APPLIED','ADMIT_CARD','EXAM_SCHEDULED','EXAM_COMPLETED','RESULT','INTERVIEW','SELECTED','REJECTED']).optional(), appliedAt: z.coerce.date().optional(), examDate: z.coerce.date().optional(), result: z.string().max(500).optional(), notes: z.string().max(3000).optional(), reminderDate: z.coerce.date().optional() }).strict();
const applicationUpdate = application.omit({job:true}).strict();
const board = z.object({name:z.string().trim().min(2).max(120),slug:z.string().trim().min(2).max(120).optional(),shortDescription:z.string().max(300).optional(),description:z.string().max(10000).optional(),about:z.string().max(10000).optional(),organization:z.string().max(160).optional(),category:z.string().max(100).optional(),officialWebsite:url,officialNotificationWebsite:url,location:z.string().max(160).optional(),icon:z.string().max(500).optional(),active:z.boolean().optional()}).strict();
const community = z.object({ name: z.string().min(2).max(120), description: z.string().max(2000).optional(), board: id.optional(), exam: z.string().max(100).optional() }).strict();
const resourceBase = z.object({ title: z.string().trim().min(2).max(200), type: z.enum(['SYLLABUS','PYQ','MOCK_TEST','STUDY_MATERIAL','HOW_TO_APPLY','OTHER']), description: z.string().max(3000).optional(), sourceType: z.enum(['EXTERNAL_URL','UPLOAD']).optional(), externalUrl: url, accessMode: z.enum(['INLINE','DOWNLOAD']).optional(), url, youtubeUrl, board: id.optional(), job: id.optional(), exam: z.string().max(100).optional(), community: id.optional() }).strict();
const validateResource = (value, ctx) => { const external=value.sourceType==='EXTERNAL_URL'||(!value.sourceType&&Boolean(value.externalUrl||value.url)); if (external && !(value.externalUrl||value.url)) ctx.addIssue({code:z.ZodIssueCode.custom,path:['externalUrl'],message:'A valid HTTP/HTTPS resource URL is required.'}); if(external&&value.accessMode) ctx.addIssue({code:z.ZodIssueCode.custom,path:['accessMode'],message:'Access mode applies to uploaded files only.'}); };
const resource = resourceBase.superRefine(validateResource);
const resourcePatch = resourceBase.partial().superRefine(validateResource);
module.exports = { id, register, login, profile, verifyEmail, forgotPassword, resetPassword, changePassword, sendOtp, verifyOtp, phoneLogin, job, jobDraft, application, applicationUpdate, board, community, resource, resourcePatch };
