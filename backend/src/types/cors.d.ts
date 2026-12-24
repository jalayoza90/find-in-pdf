declare module 'cors' {
  import { RequestHandler } from 'express';
  function cors(options: { origin: string }): RequestHandler;
  export = cors;
}
