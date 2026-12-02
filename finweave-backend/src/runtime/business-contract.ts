// Explicit additive local revision; canonical API005 bytes and pin remain unchanged.
export const businessRevision='FW-BUSINESS-001';
export const extensionOperations=['retryImportJob','getBusinessHistory','compareSimulations','listForecastRuns','getForecastInputs','setFinancialCoverage','listFinancialCoverage'];
export function extendBusinessContract(c:any) {
 const s=c.components.schemas,id={type:'string',pattern:'^[A-Za-z0-9_-]{1,80}$'},nullable=(x:any)=>({anyOf:[x,{type:'null'}]}),obj=(fields:any,required=Object.keys(fields))=>({type:'object',properties:fields,required,additionalProperties:false}),ref=(n:string)=>({'$ref':'#/components/schemas/'+n});
 // FW-ASSISTANT-001: a Plan-only scenario has no Goal. Zero proposed
 // contribution is meaningful; this does not relax positive actual amounts.
 const planned=s.simulatePlanningDraftOutput.properties.result.properties;
 planned.goalId=nullable(planned.goalId);planned.goalVersion=nullable(planned.goalVersion);
 planned.amount.properties.value.pattern='^(0|[1-9]\\d{0,17})$';
 // FW-ASSISTANT-002 local extension: owner-provided typed intent and a scoped
 // evidence projection. Historical API005 is never rewritten.
 for(const op of ['startAgentRun','answerAgentRun'])s[op+'Input'].properties.proposalBody=structuredClone(s.createPlanningDraftInput.properties.body);
 s.startAgentRunInput.properties.draftId=nullable(id);
 s.startAgentRunInput.properties.reserveConfirmed={type:'boolean'};
 s.answerAgentRunInput.properties.reserveConfirmed={const:true};
 s.answerAgentRunInput.properties.settings=structuredClone(s.startAgentRunInput.properties.settings);
 s.Error.properties.code.enum.push('SNAPSHOT_UNAVAILABLE','INSUFFICIENT_DATA','INSUFFICIENT_FUNDS','GOAL_CRITERION_UNMET','GOAL_LIQUIDITY_UNMET','ACTUAL_ALREADY_LINKED','CSV_INVALID','CSV_LIMIT','CSV_MAPPING_INVALID','SELECTION_INVALID','PREVIEW_ALREADY_CONFIRMED','PRIVACY_REPHRASE','MODEL_UNAVAILABLE','HISTORY_UNAVAILABLE','CONTEXT_LIMIT','QUESTION_CONFLICT');
 for(const op of ['getTransaction','getAccount','getHolding','getPresentationSnapshot','listPlanItems','listGoals','getGoalProgress','getPlanForecast'])s[op+'Input'].properties.context=structuredClone(s.getOverviewInput.properties.context);
 const holding=s.getPresentationSnapshotOutput.properties.data.properties.holdings.items.properties;holding.catalogId=id;
 holding.quotes.items.properties.recordedAt={type:'string',format:'date-time'};
 holding.quotes.items.properties.date={type:'string',anyOf:[{format:'date'},{format:'date-time'}]};
 const source=s.getPresentationSnapshotOutput.properties.data.properties.sources.items.properties;for(const k of ['lastSuccess','lastAttempt'])source[k]=nullable(source[k]);
 const inputs:any={retryImportJob:obj({id,expectedVersion:{type:'integer',minimum:0},reason:{type:'string',minLength:1,maxLength:500}}),getBusinessHistory:obj({id,type:{enum:['plan','goal','import','simulation','forecast']}}),compareSimulations:obj({ids:{type:'array',items:id,minItems:2,maxItems:10,uniqueItems:true}}),listForecastRuns:s.listImportJobsInput,getForecastInputs:obj({id})};
 const outputs:any={retryImportJob:s.getImportJobOutput,getBusinessHistory:obj({items:{type:'array',items:s.listPlanItemsOutput.properties.items.items.properties.history.items}}),compareSimulations:obj({items:{type:'array',items:s.getSimulationOutput},sameBaseline:{type:'boolean'}}),listForecastRuns:obj({items:{type:'array',items:ref('ForecastRun')},nextCursor:nullable(id),snapshotVersion:{type:'integer',minimum:0},totalCount:nullable({type:'integer',minimum:0})})};
 inputs.getPlanningSimulation=obj({id});outputs.getPlanningSimulation=s.simulatePlanningDraftOutput;
 inputs.getAgentEvidence=obj({id});
 const count={type:'integer',minimum:0},metric=s.sendAssistantMessageOutput.properties.result.anyOf[0].properties.metrics.items;
 outputs.getAgentEvidence=obj({runId:id,mode:{enum:['deterministic','local_model']},baseVersion:count,stale:{type:'boolean'},activeMillis:count,modelRounds:count,inputTokens:count,outputTokens:count,actions:count,text:{type:'string',maxLength:500},metrics:{type:'array',items:metric},journal:{type:'array',items:obj({ordinal:count,phase:{enum:['reserved','committed']},digest:{type:'string'},generation:count,capability:nullable({type:'string'})})}});
 outputs.getForecastInputs=obj({runId:id,inputDigest:{type:'string',pattern:'^[a-f0-9]{64}$'},baseSnapshotId:id,baseFinancialVersion:{type:'integer',minimum:0},asOf:{type:'string',format:'date-time'},request:s.startForecastRunInput,snapshotRefs:s.getOverviewOutput.properties.snapshotRefs,engineVersion:{type:'string'},modelVersion:{type:'string'},runtimeVersion:{type:'string'},engineDigest:nullable({type:'string',pattern:'^[a-f0-9]{64}$'})});
 inputs.setFinancialCoverage=obj({accountId:id,start:s.createPlanItemInput.properties.start,endExclusive:s.getOverviewInput.properties.context.properties.period.properties.endExclusive,reason:{type:'string',minLength:1,maxLength:500}});inputs.listFinancialCoverage=s.listImportJobsInput;outputs.setFinancialCoverage=s.archiveGoalOutput;outputs.listFinancialCoverage=obj({items:{type:'array',items:obj({id,accountId:id,start:inputs.setFinancialCoverage.properties.start,endExclusive:inputs.setFinancialCoverage.properties.endExclusive,declaredBy:id,recordedAt:{type:'string',format:'date-time'},basis:{const:'owner-declared'}})},nextCursor:nullable(id),snapshotVersion:{type:'integer',minimum:0},totalCount:nullable({type:'integer',minimum:0})});
 for(const op of [...extensionOperations,'getPlanningSimulation','getAgentEvidence']){s[op+'Input']=inputs[op];s[op+'Output']=outputs[op];const mutation=['retryImportJob','setFinancialCoverage'].includes(op);s[op+'Request']=structuredClone(s[mutation?'archiveGoalRequest':'getGoalProgressRequest']);s[op+'Request'].properties.operationId={const:op};s[op+'Request'].properties.input=ref(op+'Input');s[op+'Reply']=structuredClone(s.getGoalProgressReply);s[op+'Reply'].properties.data=ref(op+'Output');const post=structuredClone(c.paths['/v2/operations/'+(mutation?'archiveGoal':'getGoalProgress')].post);post.operationId=op;post.summary=op+' — '+(mutation?'mutation':'query');post.requestBody.content['application/json'].schema=ref(op+'Request');post.responses['200'].content['application/json'].schema=ref(op+'Reply');post['x-finweave']={actor:'owner',kind:mutation?'mutation':'query',availability:'LOCAL_POSTGRES_EXECUTABLE',contractRevision:['getPlanningSimulation','getAgentEvidence'].includes(op)?'FW-ASSISTANT-002':businessRevision};c.paths['/v2/'+(['getPlanningSimulation','getAgentEvidence'].includes(op)?'assistant':'business')+'/'+op]={post};}
 s.previewMutationInput.oneOf.push(obj({operationId:{const:'setFinancialCoverage'},input:ref('setFinancialCoverageInput'),expectedWorkspaceVersion:s.createPlanItemRequest.properties.mutation.properties.expectedWorkspaceVersion,expectedObjectVersions:s.createPlanItemRequest.properties.mutation.properties.expectedObjectVersions}));
 for(const v of s.previewMutationInput.oneOf){if(v?.properties)v.properties.context=structuredClone(s.getOverviewInput.properties.context);}
 return c;
}
