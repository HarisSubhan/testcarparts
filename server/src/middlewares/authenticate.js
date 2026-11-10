import { bearer, verifyToken } from "../services/token.service.js";
export async function authenticate(req,_res,next){req.auth={userId:null,email:null};const token=bearer(req);if(token){try{const claims=verifyToken(token);if(claims.typ!=="refresh"){req.auth.userId=claims.sub;req.auth.email=claims.email;req.auth.claims=claims}}catch{/* handled by protected routes */}}return next()}
