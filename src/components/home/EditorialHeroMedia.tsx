"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const slides = [
  { src: "/images/products/seyon-pink-gold-embroidered-blouse.jpeg", alt: "Pink blouse with fine gold embroidery from the SEYON collection" },
  { src: "/images/products/seyon-turquoise-embroidered-saree.jpeg", alt: "Turquoise saree with embroidered detail from the SEYON collection" },
  { src: "/images/products/seyon-purple-dash-kurta.jpeg", alt: "Purple traditional kurta from the SEYON collection" },
] as const;

export function EditorialHeroMedia() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setActive((current) => (current + 1) % slides.length), 5200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="absolute inset-0">
      {slides.map((slide, index) => (
        <Image
          key={slide.src}
          src={slide.src}
          alt={slide.alt}
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 56vw, 100vw"
          className={`object-cover object-center transition-[opacity,transform] duration-[1400ms] ease-out ${index === active ? "scale-100 opacity-100" : "scale-105 opacity-0"}`}
        />
      ))}
      <div className="absolute bottom-7 right-6 flex gap-2 sm:bottom-10 sm:right-10" aria-label="Hero slides">
        {slides.map((slide, index) => (
          <button key={slide.src} type="button" aria-label={`Show slide ${index + 1}`} onClick={() => setActive(index)} className={`h-px transition-all duration-500 ${index === active ? "w-8 bg-ivory" : "w-4 bg-beige/60"}`} />
        ))}
      </div>
    </div>
  );
}
