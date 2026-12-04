/// <reference types="vite/client" />

declare module 'virtual:photos-manifest' {
  export interface ScannedPhotoItem {
    id: number;
    src: string;
    label: string;
  }

  const photos: ScannedPhotoItem[];
  export default photos;
}
