import {ApiError} from './api-error';
/** An edge error is not proof of an incompatible backend version. */
export function assertResponseRevision(response:Response,expected:string,mutation:boolean){
 const revision=response.headers.get('X-FW-Contract-Revision');
 if(revision===expected)return;
 if(!revision)throw new ApiError('Chưa kết nối được máy chủ FinWeave. Nội dung được giữ để thử lại.','SERVICE_UNAVAILABLE',response.status>=500?response.status:502,true,[],null,mutation?'unknown':null);
 throw new ApiError('Ứng dụng và máy chủ đang khác phiên bản. Hãy tải lại trang.','UPDATE_REQUIRED',502);
}
