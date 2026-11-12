"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useRef, useEffect } from "react";
import { useMotionPreference } from "@/context/MotionContext";

interface VideoPlayerProps {
  srcMp4?: string;
  srcWebm?: string;
  poster: string;
  alt: string;
  className?: string;
  aspectRatio?: "16/9" | "9/16" | "4/3" | "auto";
  priority?: boolean;
}

export function VideoPlayer({
  srcMp4,
  srcWebm,
  poster,
  alt,
  className = "",
  aspectRatio = "16/9",
  priority = false,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { motionMode } = useMotionPreference();
  const isReducedMotion = motionMode === "reduced";
  const hasVideoSource = Boolean(srcMp4 || srcWebm);

  // Play/pause strictly based on viewport intersection when motion is enabled
  useEffect(() => {
    const video = videoRef.current;
    const container = containerRef.current;
    if (!video || !container || !hasVideoSource || isReducedMotion) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            video.play().catch(() => {
              // Handled quietly if browser policy restricts
            });
          } else {
            video.pause();
          }
        });
      },
      { threshold: 0.15 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [isReducedMotion, hasVideoSource]);

  const aspectClass =
    aspectRatio === "16/9"
      ? "aspect-video"
      : aspectRatio === "9/16"
      ? "aspect-[9/16]"
      : aspectRatio === "4/3"
      ? "aspect-[4/3]"
      : "";

  return (
    <div
      ref={containerRef}
      data-testid="video-player-container"
      className={`relative overflow-hidden bg-black ${aspectClass} ${className}`}
    >
      {/* If reduced motion is requested or no video exists, render the poster image */}
      {isReducedMotion || !hasVideoSource ? (
        <img
          src={poster}
          alt={alt}
          className="w-full h-full object-cover"
          loading={priority ? "eager" : "lazy"}
        />
      ) : (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          controls={false}
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          onContextMenu={(e) => e.preventDefault()}
          preload={priority ? "auto" : "metadata"}
          poster={poster}
          className="w-full h-full object-cover select-none pointer-events-none"
          aria-hidden="true"
        >
          {srcWebm && <source src={srcWebm} type="video/webm" />}
          {srcMp4 && <source src={srcMp4} type="video/mp4" />}
          {/* Fallback image */}
          <img src={poster} alt={alt} className="w-full h-full object-cover" />
        </video>
      )}
    </div>
  );
}
