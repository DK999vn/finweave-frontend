export function extendBudgetContract(c:any){
 const s=c.components.schemas,ref=(name:string)=>({'$ref':'#/components/schemas/'+name}),obj=(properties:any)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
 const amount={type:'string',pattern:'^(0|[1-9][0-9]{0,14})$'},id={type:'string',pattern:'^[A-Za-z0-9_-]{1,80}$'};
 const body=obj({month:{type:'string',pattern:'^[0-9]{4}-(0[1-9]|1[0-2])$'},accountIds:{type:'array',items:id,uniqueItems:true,minItems:1,maxItems:100},income:amount,reserve:amount,categories:{type:'array',minItems:1,maxItems:40,items:obj({category:{type:'string',minLength:1,maxLength:80},amount})}});
 s.saveMonthlyBudgetInput=body;s.saveMonthlyBudgetOutput=structuredClone(s.archiveGoalOutput);
 const op='saveMonthlyBudget';s[op+'Request']=structuredClone(s.archiveGoalRequest);s[op+'Request'].properties.operationId={const:op};s[op+'Request'].properties.input=ref(op+'Input');s[op+'Reply']=structuredClone(s.archiveGoalReply);s[op+'Reply'].properties.data=ref(op+'Output');
 const post=structuredClone(c.paths['/v2/operations/archiveGoal'].post);post.operationId=op;post.summary='Save a monthly spending allocation after owner preview';post.requestBody.content['application/json'].schema=ref(op+'Request');post.responses['200'].content['application/json'].schema=ref(op+'Reply');post['x-finweave']={actor:'owner',kind:'mutation',availability:'LOCAL_POSTGRES_EXECUTABLE',contractRevision:'FW-BUDGET-001'};c.paths['/v2/business/'+op]={post};
 s.previewMutationInput.oneOf.push(obj({operationId:{const:op},input:ref(op+'Input'),expectedWorkspaceVersion:s.createPlanItemRequest.properties.mutation.properties.expectedWorkspaceVersion,expectedObjectVersions:s.createPlanItemRequest.properties.mutation.properties.expectedObjectVersions}));
 const budget=structuredClone(body);budget.properties.id=id;budget.properties.version={type:'integer',minimum:0};budget.required.push('id','version');s.getPresentationSnapshotOutput.properties.data.properties.monthlyBudgets={type:'array',items:budget};
 const patch=(node:any)=>{if(!node||typeof node!=='object')return;const p=node.properties;if(p?.kind?.enum?.includes('investment')&&p.recurrence&&p.dayOfMonth&&p.start)p.goalId={anyOf:[id,{type:'null'}]};if(p?.name&&p.target&&p.due&&p.contributionSchedule)p.priority={type:'integer',minimum:1,maximum:3};for(const x of Object.values(node))if(Array.isArray(x))x.forEach(patch);else if(x&&typeof x==='object')patch(x);};patch(s);
 s.getPresentationSnapshotOutput.properties.data.properties.plans.items.properties.goalId=id;
 s.getPresentationSnapshotOutput.properties.data.properties.goals.items.properties.priority={type:'integer',minimum:1,maximum:3};
 return c;
}
