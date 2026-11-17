import gateway, {type Env} from './worker-gateway';

declare const __FW_UPSTREAM__: string;
type PagesEnv = Env & {ASSETS: {fetch(request:Request):Promise<Response>}};

export default {
  async fetch(request:Request,env:PagesEnv):Promise<Response>{
    const path=new URL(request.url).pathname;
    if(path.startsWith('/v2/')||path==='/health'){
      return gateway.fetch(request,{...env,UPSTREAM_BACKEND_URL:env.UPSTREAM_BACKEND_URL||__FW_UPSTREAM__});
    }
    return env.ASSETS.fetch(request);
  },
};
