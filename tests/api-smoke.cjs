'use strict';

const assert = require('node:assert/strict');

process.env.GITHUB_OWNER = 'sreuou';
delete process.env.GITHUB_TOKEN;

const mockResponses = {
  profile: {
    login: 'sreuou', name: 'Sreuou', avatar_url: 'https://example.test/avatar.png',
    html_url: 'https://github.com/sreuou', bio: 'Software developer',
    public_repos: 2, followers: 3, following: 4, public_gists: 0
  },
  repositories: [
    { id:1,name:'portfolio',full_name:'sreuou/portfolio',private:false,fork:false,owner:{login:'sreuou'},
      html_url:'https://github.com/sreuou/portfolio',description:'Portfolio',language:'JavaScript',
      stargazers_count:5,forks_count:1,updated_at:'2026-12-09T10:00:00Z',pushed_at:'2026-12-09T10:00:00Z',topics:['portfolio'] },
    { id:2,name:'private-repo',full_name:'sreuou/private-repo',private:true,fork:false,owner:{login:'sreuou'},html_url:'https://github.com/sreuou/private-repo' },
    { id:3,name:'forked-repo',full_name:'sreuou/forked-repo',private:false,fork:true,owner:{login:'sreuou'},html_url:'https://github.com/sreuou/forked-repo' }
  ],
  events: [
    { id:'evt-1',type:'PushEvent',repo:{name:'sreuou/portfolio'},created_at:'2026-12-09T10:00:00Z',payload:{size:2,ref:'refs/heads/main'} }
  ],
  commits: [
    { sha:'abc123456789',commit:{message:'Add API\n\nDetails',author:{date:'2026-12-09T10:00:00Z'}},
      author:{login:'sreuou'},html_url:'https://github.com/sreuou/portfolio/commit/abc123456789' }
  ]
};

const upstreamCalls=[];
global.fetch=async (url)=>{
  const value=String(url); upstreamCalls.push(value);
  let payload;
  if (value.endsWith('/users/sreuou')) payload=mockResponses.profile;
  else if (value.includes('/users/sreuou/repos')) payload=mockResponses.repositories;
  else if (value.includes('/users/sreuou/events/public')) payload=mockResponses.events;
  else if (value.includes('/repos/sreuou/portfolio/commits')) payload=mockResponses.commits;
  else return new Response('Not found',{status:404});
  return new Response(JSON.stringify(payload),{status:200,headers:{
    'content-type':'application/json','x-ratelimit-remaining':'55',
    'x-ratelimit-reset':String(Math.floor(Date.now()/1000)+3600)
  }});
};

function mockResponse(){
  return {
    headers:{},statusCode:200,body:null,
    setHeader(name,value){this.headers[name]=value;},
    status(code){this.statusCode=code;return this;},
    json(value){this.body=value;return this;}
  };
}

async function main(){
  const overviewHandler=require('../routes/github/overview');
  const overviewRes=mockResponse();
  await overviewHandler({method:'GET',query:{}},overviewRes);
  assert.equal(overviewRes.statusCode,200);
  assert.equal(overviewRes.body.success,true);
  assert.equal(overviewRes.body.profile.login,'sreuou');
  assert.equal(overviewRes.body.repositories.length,1,'private repositories and forks must be excluded');
  assert.equal(overviewRes.body.repositories[0].name,'portfolio');
  assert.equal(overviewRes.body.summary.totalStars,5);
  assert.equal(overviewRes.body.activity[0].summary,'Pushed 2 commits');
  assert.equal(overviewRes.body.refreshAfterSeconds,180);
  assert.match(overviewRes.headers['Cache-Control'],/s-maxage=180/);

  const commitsHandler=require('../routes/github/commits');
  const commitsRes=mockResponse();
  await commitsHandler({method:'GET',query:{repo:'portfolio'}},commitsRes);
  assert.equal(commitsRes.statusCode,200);
  assert.equal(commitsRes.body.commits[0].shortSha,'abc1234');
  assert.equal(commitsRes.body.commits[0].message,'Add API');

  const invalidRes=mockResponse();
  await commitsHandler({method:'GET',query:{repo:'../secrets'}},invalidRes);
  assert.equal(invalidRes.statusCode,400);

  const healthHandler=require('../routes/health');
  const healthRes=mockResponse();
  await healthHandler({method:'GET'},healthRes);
  assert.equal(healthRes.statusCode,200);
  assert.equal(healthRes.body.status,'ok');

  const docsHandler=require('../routes/docs');
  const docsRes=mockResponse();
  await docsHandler({method:'GET'},docsRes);
  assert.equal(docsRes.statusCode,200);
  assert.ok(docsRes.body.endpoints.some((item)=>item.path==='/api/v1/github/overview'));

  const {verifyGitHubSignature,normalizeWebhookEvent,validProjectInput}=require('../lib/validation');
  const crypto=require('node:crypto');
  const secret='test-webhook-secret';
  const raw=Buffer.from('{"action":"created"}');
  const signature='sha256='+crypto.createHmac('sha256',secret).update(raw).digest('hex');
  assert.equal(verifyGitHubSignature(raw,signature,secret),true);
  assert.equal(verifyGitHubSignature(raw,signature,'wrong-secret'),false);
  assert.equal(verifyGitHubSignature(raw,'sha1='+signature.slice(7),secret),false);

  const webhook=normalizeWebhookEvent('push',{
    repository:{full_name:'sreuou/portfolio',private:false,fork:false,owner:{login:'sreuou'}},
    sender:{login:'sreuou'},ref:'refs/heads/main',after:'abc123',
    commits:[{message:'this text is not retained'}]
  });
  assert.equal(webhook.summary,'Pushed 1 commit');
  assert.equal(webhook.safePayload.commitCount,1);
  assert.equal(JSON.stringify(webhook.safePayload).includes('not retained'),false);
  assert.equal(normalizeWebhookEvent('push',{
    repository:{full_name:'sreuou/private',private:true,fork:false,owner:{login:'sreuou'}}
  }),null);
  assert.equal(normalizeWebhookEvent('push',{
    repository:{full_name:'other/repo',private:false,fork:false,owner:{login:'other'}}
  }),null);
  assert.ok(validProjectInput({name:'Atlas',slug:'atlas-launcher',status:'active'},false));
  assert.ok(validProjectInput({name:'Atlas',slug:'atlas-launcher',url:'https://atlas-launcher.xyz'},false));
  assert.equal(validProjectInput({name:'Atlas',slug:'../bad'},false),null);
  assert.equal(validProjectInput({name:'X',slug:'bad',url:'javascript:alert(1)'},false),null);

  const {pagination}=require('../lib/api-utils');
  assert.deepEqual(pagination({page:'2',limit:'12'},10,50),{page:2,limit:12,offset:12});
  assert.equal(pagination({page:'-1'},10,50),null);
  assert.equal(pagination({limit:'999'},10,50),null);

  process.env.ADMIN_SESSION_SECRET='test-session-secret';
  const {issueSession,verifySession,COOKIE_NAME}=require('../lib/admin-auth');
  const session=issueSession();
  const sessionReq={headers:{cookie:COOKIE_NAME+'='+encodeURIComponent(session.token)}};
  assert.equal(verifySession(sessionReq),true);
  assert.equal(verifySession({headers:{cookie:COOKIE_NAME+'=broken'}}),false);

  const v1Docs=require('../routes/v1/docs');
  const v1Res=mockResponse();
  await v1Docs({method:'GET',headers:{}},v1Res);
  assert.equal(v1Res.statusCode,200);
  assert.equal(v1Res.body.version,'1.0.0');
  assert.ok(v1Res.body.endpoints.some((item)=>item.path==='/api/v1/live'));

  const router=require('../api/router');
  const routerDocsRes=mockResponse();
  await router({method:'GET',url:'/api/router?path=v1%2Fdocs',headers:{},query:{path:'v1/docs'}},routerDocsRes);
  assert.equal(routerDocsRes.statusCode,200);
  assert.equal(routerDocsRes.body.version,'1.0.0');
  const notFoundRes=mockResponse();
  await router({method:'GET',url:'/api/router?path=not-a-route',headers:{},query:{path:'not-a-route'}},notFoundRes);
  assert.equal(notFoundRes.statusCode,404);

  const adminSession=require('../routes/admin/session');
  const adminSessionRes=mockResponse();
  await adminSession({method:'GET',headers:{}},adminSessionRes);
  assert.equal(adminSessionRes.statusCode,200);
  assert.equal(adminSessionRes.body.authenticated,false);

  console.log('API smoke tests passed. Mock GitHub calls:',upstreamCalls.length);
}

main().catch((error)=>{console.error(error);process.exitCode=1;});
