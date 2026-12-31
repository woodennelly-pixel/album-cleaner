package com.self.albumclean.postcard;

/**
 * 明信片请求的副作用守卫（纯 Java，无 Android 依赖）。
 *
 * 满足方案中的安全要求：
 * - 连点只生成一次：任务进行中再次 begin 返回 null；
 * - 点击时绑定页面代次、媒体身份与模板版本；结果落地前用 {@link #matches} 或
 *   {@link #isCurrent} 复核——三者一致且票据仍属于本实例、仍有效才可回显预览；
 * - 取消或结束时当前票据立即失效：之后任何 matches/isCurrent 都返回 false，
 *   排队中的 UI 回调不得再显示预览；旧票据也不能结束新任务或其他实例的任务；
 * - 媒体身份必须非空（页面代次、模板版本为正数），来源由调用方从当前授权照片行解析。
 *
 * 生命周期约定：渲染成功并把预览交给 UI 后，票据保持活动直到分享、取消或离开页面，
 * 以便 postcardShare 前复核；失败回显或分享完成后调用 finish 释放单飞位。
 * 结束后下一次生成需重新 begin。
 *
 * 主线程只做 UI 与唤起系统面板；解码/渲染/编码由调用方放到后台线程执行。
 */
public final class PostcardJobGuard {
    /** 一次生成的票据：除 token 外持有属主；取消/结束后不可再通过复核。 */
    public static final class Ticket {
        public final long token;
        public final long pageGeneration;
        public final String mediaIdentity;
        public final int templateVersion;
        final PostcardJobGuard owner;
        boolean invalidated;

        Ticket(PostcardJobGuard owner, long token, long pageGeneration, String mediaIdentity, int templateVersion) {
            this.owner = owner;
            this.token = token;
            this.pageGeneration = pageGeneration;
            this.mediaIdentity = mediaIdentity;
            this.templateVersion = templateVersion;
        }
    }

    private long nextToken = 1;
    private Ticket active;

    /** 尝试开始一次生成；已有任务进行中、媒体身份为空或版本号非法时返回 null。 */
    public synchronized Ticket begin(long pageGeneration, String mediaIdentity, int templateVersion) {
        if (active != null) return null;
        if (pageGeneration <= 0 || templateVersion <= 0) return null;
        if (mediaIdentity == null) return null;
        String id = mediaIdentity.trim();
        if (id.isEmpty()) return null;
        active = new Ticket(this, nextToken++, pageGeneration, id, templateVersion);
        return active;
    }

    /** 生成结束并释放单飞位；票据不是本实例当前票据时返回 false，且不影响新任务。 */
    public synchronized boolean finish(Ticket ticket) {
        if (ticket == null || ticket.owner != this || active != ticket) return false;
        ticket.invalidated = true;
        active = null;
        return true;
    }

    /** 取消当前请求：当前票据立即失效，排队中的预览回显会被复核拒绝。 */
    public synchronized void cancel() {
        if (active != null) {
            active.invalidated = true;
            active = null;
        }
    }

    /** 当前是否有任务进行中。 */
    public synchronized boolean isBusy() {
        return active != null;
    }

    /** 该票据是否仍是本实例当前有效的活动票据（主线程回显预览前核对）。 */
    public synchronized boolean isCurrent(Ticket ticket) {
        return ticket != null && ticket.owner == this && active == ticket && !ticket.invalidated;
    }

    /**
     * 结果落地前复核：票据有效且仍活动、页面代次/媒体身份/模板版本三者一致才返回 true。
     * 取消、结束、被新任务取代、属于其他实例、字段不一致、身份为空都返回 false。
     */
    public static boolean matches(Ticket ticket, long pageGeneration, String mediaIdentity, int templateVersion) {
        if (ticket == null || ticket.owner == null) return false;
        if (pageGeneration <= 0 || templateVersion <= 0) return false;
        if (mediaIdentity == null) return false;
        String id = mediaIdentity.trim();
        if (id.isEmpty() || ticket.mediaIdentity == null || ticket.mediaIdentity.isEmpty()) return false;
        synchronized (ticket.owner) {
            if (ticket.invalidated || ticket.owner.active != ticket) return false;
            return ticket.pageGeneration == pageGeneration
                    && ticket.mediaIdentity.equals(id)
                    && ticket.templateVersion == templateVersion;
        }
    }
}
