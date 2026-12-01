import {proxyToSiliconFlow} from "../_shared/siliconflow.js";
import {getSessionUser, unauthorizedResponse} from "../_shared/auth.js";
import {runApi} from "../_shared/api.js";

export const onRequestPost = runApi("api/images", async (context, requestId) => {
    const userId = await getSessionUser(context.request, context.env);
    if (!userId) return unauthorizedResponse();
    return proxyToSiliconFlow(context, "/v1/images/generations", requestId);
});