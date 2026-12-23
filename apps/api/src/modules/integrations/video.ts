import crypto from "node:crypto";
import { notFound } from "../../lib/errors";
import { assertEnrolled } from "../../middleware/policy";
import type { InMemoryStore } from "../../lib/store";

export interface VideoPlaybackManifest {
  courseId: string;
  lessonId: string;
  playbackUrl: string;
  protocol: "hls";
  expiresAt: string;
  qualities: string[];
  sandbox: true;
}

export class VideoSandboxAdapter {
  constructor(
    private readonly store: InMemoryStore,
    private readonly signingSecret: string,
  ) {}

  getSignedPlayback(
    userId: string,
    courseId: string,
    lessonId: string,
    ttlSeconds = 900,
  ): VideoPlaybackManifest {
    const course = this.store.courses.get(courseId);
    if (!course) {
      throw notFound("COURSE_NOT_FOUND", `Course "${courseId}" not found`);
    }
    const lesson = course.topics
      .flatMap((t) => t.lessons)
      .find((l) => l.id === lessonId);
    if (!lesson) {
      throw notFound("LESSON_NOT_FOUND", `Lesson "${lessonId}" not found`);
    }

    // Strict server-side enrollment check before signing playback URL
    assertEnrolled(this.store, userId, courseId);

    const expUnix = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${courseId}:${lessonId}:${userId}:${expUnix}`;
    const sig = crypto
      .createHmac("sha256", this.signingSecret)
      .update(payload)
      .digest("hex")
      .slice(0, 32);

    return {
      courseId,
      lessonId,
      playbackUrl: `https://sandbox-media.edusphere.local/hls/${courseId}/${lessonId}/master.m3u8?exp=${expUnix}&sig=${sig}`,
      protocol: "hls",
      expiresAt: new Date(expUnix * 1000).toISOString(),
      qualities: ["1080p", "720p", "480p"],
      sandbox: true,
    };
  }
}
