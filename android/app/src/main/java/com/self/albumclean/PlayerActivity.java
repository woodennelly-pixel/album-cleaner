package com.self.albumclean;

import android.app.Activity;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import java.util.Locale;

/** 独立全屏视频播放器：单独 Activity 窗口，避免 Dialog 在部分机型上不显示视频画面。 */
public class PlayerActivity extends Activity {
    private VideoView vv;
    private SeekBar seek;
    private TextView timeTxt, playBtn, speedBtn;
    private MediaPlayer mp;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final boolean[] playing = {false};
    private final boolean[] seeking = {false};
    private final boolean[] prepared = {false};
    private final float[] speed = {1f};
    private final float[] appliedSpeed = {1f};
    private boolean closed = false;
    private long vid;
    private Uri uri;

    private String fmtClock(int ms) {
        if (ms < 0) ms = 0;
        int total = ms / 1000;
        return String.format(Locale.ROOT, "%d:%02d", total / 60, total % 60);
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (closed) return;
            try {
                if (prepared[0]) {
                    int dur = vv.getDuration();
                    int pos = vv.getCurrentPosition();
                    if (dur > 0) {
                        if (seek.getMax() != dur) seek.setMax(dur);
                        if (!seeking[0]) {
                            seek.setProgress(Math.max(0, Math.min(pos, dur)));
                            timeTxt.setText(fmtClock(pos) + " / " + fmtClock(dur));
                        }
                    }
                    boolean isp = vv.isPlaying();
                    if (isp != playing[0]) {
                        playing[0] = isp;
                        playBtn.setText(isp ? "暂停" : "播放");
                    }
                }
            } catch (Throwable ignored) {}
            handler.postDelayed(this, 500);
        }
    };

    private void applySpeed() {
        try {
            if (mp == null || closed || !vv.isPlaying()) return;
            mp.setPlaybackParams(mp.getPlaybackParams().setSpeed(speed[0]));
            appliedSpeed[0] = speed[0];
        } catch (Throwable ignored) {}
    }

    private void openSystemPlayer() {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            String mime = getContentResolver().getType(uri);
            i.setDataAndType(uri, mime != null ? mime : "video/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(i, "用系统播放器打开"));
            finish();
        } catch (Throwable t) {
            Toast.makeText(this, "无法打开系统播放器", Toast.LENGTH_SHORT).show();
        }
    }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 全面屏铺满：不让 DecorView 先行消费系统栏 insets，由下方根布局统一按安全区留白
        getWindow().setDecorFitsSystemWindows(false);
        vid = getIntent().getLongExtra("id", 0L);
        long raw = vid >> 1;
        uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, raw);

        final float density = getResources().getDisplayMetrics().density;
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setBackgroundColor(Color.BLACK);
        root.addView(column, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(0xCC000000);
        TextView backBtn = new TextView(this);
        backBtn.setText("‹ 返回");
        backBtn.setTextColor(Color.WHITE);
        backBtn.setTextSize(16f);
        backBtn.setPadding((int) (14 * density), (int) (10 * density), (int) (14 * density), (int) (10 * density));
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { finish(); }
        });
        topBar.addView(backBtn, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View spacer = new View(this);
        topBar.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        TextView sysBtn = new TextView(this);
        sysBtn.setText("系统播放");
        sysBtn.setTextColor(Color.WHITE);
        sysBtn.setTextSize(13f);
        sysBtn.setPadding((int) (10 * density), (int) (10 * density), (int) (10 * density), (int) (10 * density));
        sysBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openSystemPlayer(); }
        });
        topBar.addView(sysBtn, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        column.addView(topBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // 中间区域：用 FrameLayout 占满 topBar 与 bar 之间的剩余空间。
        // VideoView.onMeasure 在 EXACTLY 约束下会按视频比例把自身测回比例尺寸，
        // 若直接放进 LinearLayout 会被默认贴左上排布（竖屏贴左、横屏贴顶）。
        // 这里让 FrameLayout 承接权重空间，VideoView 居中，由框架完成等比适配。
        FrameLayout stage = new FrameLayout(this);
        stage.setBackgroundColor(Color.BLACK);
        column.addView(stage, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        vv = new VideoView(this);
        vv.setBackground(null);
        FrameLayout.LayoutParams vvLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        vvLp.gravity = Gravity.CENTER;
        stage.addView(vv, vvLp);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setGravity(Gravity.BOTTOM);
        bar.setBackgroundColor(0xEE000000);
        bar.setPadding((int) (10 * density), (int) (6 * density), (int) (10 * density), (int) (8 * density));

        LinearLayout topRow = new LinearLayout(this);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        topRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView skipBackBtn = new TextView(this);
        skipBackBtn.setText("-10秒");
        skipBackBtn.setTextColor(Color.WHITE);
        skipBackBtn.setTextSize(14f);
        skipBackBtn.setGravity(Gravity.CENTER);
        skipBackBtn.setPadding((int) (8 * density), (int) (10 * density), (int) (8 * density), (int) (10 * density));
        skipBackBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!prepared[0]) return;
                try {
                    int dur = Math.max(0, vv.getDuration());
                    int target = Math.max(0, Math.min(dur, vv.getCurrentPosition() - 10000));
                    vv.seekTo(target);
                    seek.setProgress(target);
                    timeTxt.setText(fmtClock(target) + " / " + fmtClock(dur));
                } catch (Throwable ignored) {}
            }
        });
        topRow.addView(skipBackBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        playBtn = new TextView(this);
        playBtn.setText("暂停");
        playBtn.setTextColor(Color.WHITE);
        playBtn.setTextSize(15f);
        playBtn.setGravity(Gravity.CENTER);
        playBtn.setPadding((int) (10 * density), (int) (10 * density), (int) (10 * density), (int) (10 * density));
        playBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!prepared[0] || closed) return;
                try {
                    if (vv.isPlaying()) {
                        vv.pause();
                        playing[0] = false;
                        playBtn.setText("播放");
                    } else {
                        int dur = vv.getDuration();
                        int pos = vv.getCurrentPosition();
                        if (dur > 0 && pos >= dur - 80) {
                            vv.seekTo(0);
                        }
                        vv.start();
                        playing[0] = true;
                        playBtn.setText("暂停");
                        if (speed[0] != appliedSpeed[0]) applySpeed();
                    }
                } catch (Throwable ignored) {}
            }
        });
        topRow.addView(playBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView skipFwdBtn = new TextView(this);
        skipFwdBtn.setText("+10秒");
        skipFwdBtn.setTextColor(Color.WHITE);
        skipFwdBtn.setTextSize(14f);
        skipFwdBtn.setGravity(Gravity.CENTER);
        skipFwdBtn.setPadding((int) (8 * density), (int) (10 * density), (int) (8 * density), (int) (10 * density));
        skipFwdBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!prepared[0]) return;
                try {
                    int dur = Math.max(0, vv.getDuration());
                    int target = Math.max(0, Math.min(dur, vv.getCurrentPosition() + 10000));
                    vv.seekTo(target);
                    seek.setProgress(target);
                    timeTxt.setText(fmtClock(target) + " / " + fmtClock(dur));
                } catch (Throwable ignored) {}
            }
        });
        topRow.addView(skipFwdBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        speedBtn = new TextView(this);
        speedBtn.setText("1.0×");
        speedBtn.setTextColor(Color.WHITE);
        speedBtn.setTextSize(14f);
        speedBtn.setGravity(Gravity.CENTER);
        speedBtn.setPadding((int) (8 * density), (int) (10 * density), (int) (8 * density), (int) (10 * density));
        speedBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (!prepared[0] || closed) return;
                if (speed[0] < 1.25f) speed[0] = 1.5f;
                else if (speed[0] < 1.75f) speed[0] = 2f;
                else speed[0] = 1f;
                speedBtn.setText(String.format(Locale.US, "%.1f×", speed[0]));
                if (vv.isPlaying()) applySpeed();
            }
        });
        topRow.addView(speedBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(topRow, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout bottomRow = new LinearLayout(this);
        bottomRow.setOrientation(LinearLayout.HORIZONTAL);
        bottomRow.setGravity(Gravity.CENTER_VERTICAL);
        seek = new SeekBar(this);
        bottomRow.addView(seek, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        timeTxt = new TextView(this);
        timeTxt.setText("0:00 / 0:00");
        timeTxt.setTextColor(Color.WHITE);
        timeTxt.setTextSize(12f);
        timeTxt.setPadding((int) (8 * density), 0, (int) (4 * density), 0);
        bottomRow.addView(timeTxt, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bar.addView(bottomRow, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        column.addView(bar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // 安全区：顶部/底部/侧边避让状态栏、导航手势条与刘海，内容排在安全区域内。
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                Insets safe = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            }
        });

        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar sb, int progress, boolean fromUser) {
                if (fromUser) timeTxt.setText(fmtClock(progress) + " / " + fmtClock(seek.getMax()));
            }
            @Override public void onStartTrackingTouch(SeekBar sb) { seeking[0] = true; }
            @Override public void onStopTrackingTouch(SeekBar sb) {
                seeking[0] = false;
                try { vv.seekTo(sb.getProgress()); } catch (Throwable ignored) {}
            }
        });

        vv.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
            @Override public void onPrepared(MediaPlayer player) {
                if (closed) return;
                try {
                    handler.removeCallbacks(tick);
                    prepared[0] = true;
                    mp = player;
                    player.setLooping(false);
                    int dur = vv.getDuration();
                    if (dur > 0) {
                        seek.setMax(dur);
                        timeTxt.setText("0:00 / " + fmtClock(dur));
                    }
                    appliedSpeed[0] = 1f;
                    vv.start();
                    playing[0] = true;
                    playBtn.setText("暂停");
                    handler.post(tick);
                } catch (Throwable ignored) {}
            }
        });
        vv.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override public boolean onError(MediaPlayer player, int what, int extra) {
                if (closed) return true;
                handler.removeCallbacks(tick);
                prepared[0] = false;
                playing[0] = false;
                Toast.makeText(PlayerActivity.this, "无法播放这个视频", Toast.LENGTH_LONG).show();
                playBtn.setText("关闭");
                playBtn.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { finish(); }
                });
                return true;
            }
        });
        vv.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
            @Override public void onCompletion(MediaPlayer player) {
                playing[0] = false;
                playBtn.setText("播放");
            }
        });

        vv.setVideoURI(uri);

        setContentView(root);
        Window w = getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.BLACK));
            w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR);
    }

    @Override public void onBackPressed() {
        finish();
    }

    @Override protected void onDestroy() {
        closed = true;
        handler.removeCallbacksAndMessages(null);
        try { vv.stopPlayback(); } catch (Throwable ignored) {}
        try { setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT); } catch (Throwable ignored) {}
        super.onDestroy();
    }
}
