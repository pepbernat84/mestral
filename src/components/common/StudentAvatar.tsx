/**
 * src/components/common/StudentAvatar.tsx
 * High-performance student avatar with photo upload & client-side compression (under 30KB)
 */

import React, { useRef, useState } from 'react';
import { Camera } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { Student } from '../../types/models';
import { useToast } from './Toast';

interface StudentAvatarProps {
  student: Student;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /**
   * Tocar la foto obre el selector per canviar-la. Només a la fitxa de l'alumne: abans ho
   * feia a tot arreu, i en passar llista, posar una nota al plànol o obrir la fitxa des de
   * la graella s'obria el selector de fotos.
   */
  editable?: boolean;
  className?: string;
}

// Un sol color per a totes les inicials (blau/turquesa de la marca). Abans cada
// alumne tenia un color diferent i la llista semblava un mosaic sense significat.
const AVATAR_STYLE = { bg: 'from-sky-100 to-cyan-100 border-sky-300', text: 'text-sky-900' };

// Extract clean initials (e.g. "Pons Coll, Miquel" -> "MP" or "PG")
function getInitials(fullName: string): string {
  if (!fullName) return '?';
  const parts = fullName.split(',').map(p => p.trim());
  if (parts.length > 1) {
    const nameInitial = parts[1].charAt(0);
    const surnameInitial = parts[0].charAt(0);
    return `${nameInitial}${surnameInitial}`.toUpperCase();
  }
  const tokens = fullName.split(' ').filter(Boolean);
  if (tokens.length >= 2) {
    return `${tokens[0].charAt(0)}${tokens[1].charAt(0)}`.toUpperCase();
  }
  return fullName.substring(0, 2).toUpperCase();
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({
  student,
  size = 'md',
  editable = false,
  className = '',
}) => {
  const { error } = useToast();
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sizeClasses = {
    xs: 'w-6 h-6 text-xs',
    sm: 'w-7 h-7 text-xs',
    md: 'w-8 h-8 text-xs',
    lg: 'w-12 h-12 text-sm',
  }[size];

  const gradient = AVATAR_STYLE;
  const initials = getInitials(student.fullName || student.name || '');

  // Compress image on client-side before saving to IndexedDB
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // que es pugui tornar a triar la mateixa foto
    if (!file) return;

    setIsUploading(true);
    try {
      const avatarUrl = await compressImage(file, 200, 200, 0.85);
      await nativeDb.update<Student>('students', student.id, s => ({ ...s, avatarUrl }));
    } catch (err) {
      console.error('Error compressing avatar:', err);
      error('No s\'ha pogut desar la foto', 'Comprova que és una imatge (JPG o PNG) i torna-ho a provar.');
    } finally {
      setIsUploading(false);
    }
  };

  const circle = `${sizeClasses} ${className} rounded-full overflow-hidden flex items-center justify-center font-bold border shadow-2xs ${
    student.avatarUrl ? 'border-slate-200 bg-slate-100' : `bg-gradient-to-tr ${gradient.bg} ${gradient.text}`
  }`;
  const picture = isUploading
    ? <span className="animate-spin text-sky-600 text-xs">⏳</span>
    : student.avatarUrl
    ? <img src={student.avatarUrl} alt={student.fullName} className="w-full h-full object-cover" />
    : <span>{initials}</span>;

  const label = `${student.avatarUrl ? 'Canviar' : 'Posar'} la foto de ${student.fullName}`;
  return (
    <div className="relative shrink-0 select-none">
      <div className={circle} title={student.fullName} aria-hidden={editable ? true : undefined}>{picture}</div>
      {editable && (
        <>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label={label}
            title={label}
            className="absolute inset-0 rounded-full bg-slate-900/40 flex items-center justify-center text-white cursor-pointer opacity-0 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-opacity"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png, image/jpeg, image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
        </>
      )}
    </div>
  );
};

/**
 * High-performance HTML5 Canvas image resizer & compressor
 */
function compressImage(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Maintain square crop
        const minDim = Math.min(width, height);
        const startX = (width - minDim) / 2;
        const startY = (height - minDim) / 2;

        canvas.width = Math.min(minDim, maxWidth);
        canvas.height = Math.min(minDim, maxHeight);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not create canvas context'));
          return;
        }

        // High quality bicubic resampling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.drawImage(
          img,
          startX,
          startY,
          minDim,
          minDim,
          0,
          0,
          canvas.width,
          canvas.height
        );

        // Export as WebP or JPEG
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('No és una imatge que es pugui obrir'));
    };
    reader.onerror = (error) => reject(error);
  });
}
