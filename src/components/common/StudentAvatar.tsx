/**
 * src/components/common/StudentAvatar.tsx
 * High-performance student avatar with photo upload & client-side compression (under 30KB)
 */

import React, { useRef, useState } from 'react';
import { Camera } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { Student } from '../../types/models';

interface StudentAvatarProps {
  student: Student;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  editable?: boolean;
  className?: string;
  onAvatarUpdated?: (newUrl: string | undefined) => void;
}

// Generate pastel background gradient deterministically from student name
function getAvatarGradient(name: string): { bg: string; text: string } {
  const gradients = [
    { bg: 'from-emerald-100 to-teal-100 border-emerald-300', text: 'text-emerald-800' },
    { bg: 'from-blue-100 to-indigo-100 border-blue-300', text: 'text-indigo-800' },
    { bg: 'from-purple-100 to-pink-100 border-purple-300', text: 'text-purple-800' },
    { bg: 'from-amber-100 to-orange-100 border-amber-300', text: 'text-amber-900' },
    { bg: 'from-rose-100 to-red-100 border-rose-300', text: 'text-rose-800' },
    { bg: 'from-cyan-100 to-sky-100 border-cyan-300', text: 'text-sky-800' },
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % gradients.length;
  return gradients[index];
}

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
  editable = true,
  className = '',
  onAvatarUpdated,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sizeClasses = {
    xs: 'w-6 h-6 text-[9px]',
    sm: 'w-7 h-7 text-[10px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-12 h-12 text-sm',
  }[size];

  const gradient = getAvatarGradient(student.fullName || student.name || 'Alumne');
  const initials = getInitials(student.fullName || student.name || '');

  // Compress image on client-side before saving to IndexedDB
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const compressedDataUri = await compressImage(file, 200, 200, 0.85);
      const updatedStudent: Student = {
        ...student,
        avatarUrl: compressedDataUri,
        updatedAt: new Date().toISOString(),
      };

      await nativeDb.put('students', updatedStudent);
      if (onAvatarUpdated) onAvatarUpdated(compressedDataUri);
    } catch (err) {
      console.error('Error compressing avatar:', err);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="relative shrink-0 select-none group"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        onClick={() => editable && fileInputRef.current?.click()}
        className={`${sizeClasses} ${className} rounded-full overflow-hidden flex items-center justify-center font-bold border shadow-2xs transition-all ${
          editable ? 'cursor-pointer group-hover:ring-2 group-hover:ring-sky-500/50' : ''
        } ${
          student.avatarUrl
            ? 'border-slate-200 bg-slate-100'
            : `bg-gradient-to-tr ${gradient.bg} ${gradient.text}`
        }`}
        title={editable ? `Canviar foto de ${student.fullName}` : student.fullName}
      >
        {isUploading ? (
          <div className="animate-spin text-sky-600 text-[10px]">⏳</div>
        ) : student.avatarUrl ? (
          <img
            src={student.avatarUrl}
            alt={student.fullName}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}

        {/* Hover overlay for camera upload icon */}
        {editable && isHovered && (
          <div className="absolute inset-0 bg-slate-900/40 rounded-full flex items-center justify-center text-white transition-opacity">
            <Camera className="w-3.5 h-3.5" />
          </div>
        )}
      </div>

      {editable && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png, image/jpeg, image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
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
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });
}
