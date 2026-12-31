const CLOUDINARY_CLOUD_NAME = 'plh06tzn'
const CLOUDINARY_UPLOAD_PRESET = 'salon_rezerwacje'
const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`

/**
 * Compresses and resizes an image file in the browser using <canvas>
 * so that its longer side does not exceed maxSize pixels.
 */
export function compressImage(file, maxSize = 1200, quality = 0.8) {
  if (!file) {
    return Promise.reject(new Error('Nie wybrano pliku ze zdjęciem.'))
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      URL.revokeObjectURL(objectUrl)

      const origWidth = img.naturalWidth || img.width
      const origHeight = img.naturalHeight || img.height

      if (!origWidth || !origHeight) {
        reject(new Error('Nie udało się odczytać wymiarów zdjęcia.'))
        return
      }

      let width = origWidth
      let height = origHeight

      if (width > maxSize || height > maxSize) {
        const scale = Math.min(maxSize / width, maxSize / height)
        width = Math.max(1, Math.round(width * scale))
        height = Math.max(1, Math.round(height * scale))
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Brak wsparcia dla przetwarzania obrazu w przeglądarce.'))
        return
      }

      // Fill white background in case source image has transparency (e.g. PNG)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Nie udało się skompresować zdjęcia.'))
            return
          }
          const origKb = (file.size / 1024).toFixed(1)
          const compKb = (blob.size / 1024).toFixed(1)
          console.log(
            `[Cloudinary] Kompresja zdjęcia: przed=${origKb} KB (${origWidth}x${origHeight}) -> po=${compKb} KB (${width}x${height}), jakość=${quality}`
          )
          const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '')
          const compressedFile = new File([blob], `${baseName}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          })
          resolve(compressedFile)
        },
        'image/jpeg',
        quality
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Wybrany plik nie jest prawidłowym obrazem.'))
    }

    img.src = objectUrl
  })
}

async function uploadCompressedPhoto(file, maxSize, quality) {
  if (!file) {
    throw new Error('Nie wybrano pliku ze zdjęciem.')
  }

  const compressedFile = await compressImage(file, maxSize, quality)

  const formData = new FormData()
  formData.append('file', compressedFile)
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET)

  const response = await fetch(CLOUDINARY_UPLOAD_URL, {
    method: 'POST',
    body: formData,
  })

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    const apiMessage = data?.error?.message
    throw new Error(
      apiMessage
        ? `Błąd wysyłania zdjęcia: ${apiMessage}`
        : 'Nie udało się wysłać zdjęcia do Cloudinary.'
    )
  }

  if (!data?.secure_url) {
    throw new Error('Cloudinary nie zwrócił adresu URL zdjęcia.')
  }

  return data.secure_url
}

/**
 * Compresses (max 1200px, quality 0.8) and uploads a dog profile photo
 * to Cloudinary, returning the resulting secure_url.
 */
export async function uploadDogPhoto(file) {
  return uploadCompressedPhoto(file, 1200, 0.8)
}

/**
 * Compresses (max 1200px, quality 0.8) and uploads a booking Before/After photo
 * to Cloudinary, returning the resulting secure_url.
 */
export async function uploadBookingPhoto(file) {
  return uploadCompressedPhoto(file, 1200, 0.8)
}

/**
 * Compresses (max 1600px, quality 0.8) and uploads a visit/gallery photo
 * to Cloudinary, returning the resulting secure_url.
 */
export async function uploadVisitPhoto(file) {
  return uploadCompressedPhoto(file, 1600, 0.8)
}

/**
 * Injects Cloudinary transformation parameters into an upload URL
 * for fast mobile loading, optionally applying a saved square crop.
 */
export function getOptimizedDogPhotoUrl(
  url,
  transform = 'c_fill,w_400,h_400,q_auto,f_auto',
  crop = null
) {
  if (!url || typeof url !== 'string') return ''
  if (!url.includes('/upload/')) return url

  const effectiveTransform = transform || 'c_fill,w_400,h_400,q_auto,f_auto'
  let fullTransform = effectiveTransform

  if (
    crop &&
    Number.isFinite(crop.x) &&
    Number.isFinite(crop.y) &&
    Number.isFinite(crop.width) &&
    Number.isFinite(crop.height) &&
    crop.width > 0 &&
    crop.height > 0
  ) {
    const x = Math.max(0, Math.round(crop.x))
    const y = Math.max(0, Math.round(crop.y))
    const w = Math.max(1, Math.round(crop.width))
    const h = Math.max(1, Math.round(crop.height))
    fullTransform = `c_crop,g_north_west,x_${x},y_${y},w_${w},h_${h}/${effectiveTransform}`
  }

  if (url.includes(`/upload/${fullTransform}/`)) return url
  return url.replace('/upload/', `/upload/${fullTransform}/`)
}

/**
 * Returns the full-resolution Cloudinary URL optimized with q_auto,f_auto
 * without cropping (for Lightbox preview).
 */
export function getFullCloudinaryPhotoUrl(url) {
  return getOptimizedDogPhotoUrl(url, 'q_auto,f_auto')
}
