import {it,expect,vi,afterEach} from 'vitest';

const transport=vi.hoisted(()=>({realCall:vi.fn(),selectWorkspace:vi.fn(),activeWorkspace:()=>null,requestOptions:()=>({})}));
vi.mock('../src/services/real-transport',()=>transport);
vi.mock('../src/services/real-import',()=>({importCall:vi.fn()}));
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetModules();vi.clearAllMocks();});

it('a real web signup creates an empty workspace without seeded financial accounts',async()=>{
 vi.stubEnv('VITE_DATA_MODE','backend');
 vi.stubGlobal('window',{});
 vi.stubGlobal('navigator',{webdriver:false});
 transport.realCall.mockImplementation(async(operation:string)=>{
  if(operation==='verifyIdentityChallenge')return {data:{session:{workspaceIds:[]},profile:{email:'owner@example.test'},synthetic:false}};
  if(operation==='createWorkspace')return {data:{id:'new-workspace',version:0}};
  throw Error('Unexpected financial write: '+operation);
 });
 const {identityServices,identityOptions}=await import('../src/services/api');
 await identityServices.verifyIdentityChallenge({challengeId:'challenge',code:'123456'},identityOptions());
 expect(transport.realCall.mock.calls.map(c=>c[0])).toEqual(['verifyIdentityChallenge','createWorkspace']);
 expect(transport.selectWorkspace).toHaveBeenCalledWith('new-workspace');
});
