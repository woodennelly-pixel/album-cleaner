package com.self.albumclean.postcard;

/**
 * 明信片请求的副作用守卫（纯 Java，无 Android 依赖）。
 *
 * 满足方案中的安全要求：
 * - 连点只生成一次：任务进行中再次 begin 返回 null；
 * - 点击时绑定页面代次、媒体身份与模板版本，生成后和分享前复核三者一致，过期结果丢弃；
 * - 取消后当前票据失效，后台返回的结果不再生效。
 *
 * 主线程只做 UI 与唤起系统面板；解码/渲染/编码由调用方放到后台线程执行。
 */
public final class PostcardJobGuard {
    /** 一次生成的票据：不可变，用于结果落地前复核。 */
    public static final class Ticket {
        public final long token;
        public final long pageGeneration;
        public final String mediaIdentity;
        public final int templateVersion;

        Ticket(long token, long pageGeneration, String mediaIdentity, int templateVersion) {
            this.token = token;
            this.pageGeneration = pageGeneration;
            this.mediaIdentity = mediaIdentity == null ? "" : mediaIdentity;
            this.templateVersion = templateVersion;
        }
    }

    private long nextToken = 1;
    private Ticket active;

    /** 尝试开始一次生成；已有任务进行中时返回 null（连点只生成一次）。 */
    public synchronized Ticket begin(long pageGeneration, String mediaIdentity, int templateVersion) {
        if (active != null) return null;
        active = new Ticket(nextToken++, pageGeneration, mediaIdentity, templateVersion);
        return active;
    }

    /** 生成结束（成功或失败）并交还票据；票据不是当前活动票据时返回 false。 */
    public synchronized boolean finish(Ticket ticket) {
        if (ticket == null || active == null || active.token != ticket.token) return false;
        active = null;
        return true;
    }

    /** 取消当前请求；后台随后返回的结果会被 {@link #finish} 拒绝并丢弃。 */
    public synchronized void cancel() {
        active = null;
    }

    /** 当前是否有任务进行中。 */
    public synchronized boolean isBusy() {
        return active != null;
    }

    /** 结果落地前复核：页面代次、媒体身份、模板版本三者都一致才算有效。 */
    public static boolean matches(Ticket ticket, long pageGeneration, String mediaIdentity, int templateVersion) {
        if (ticket == null) return false;
        String id = mediaIdentity == null ? "" : mediaIdentity;
        return ticket.pageGeneration == pageGeneration
                && ticket.mediaIdentity.equals(id)
                && ticket.templateVersion == templateVersion;
    }
}
