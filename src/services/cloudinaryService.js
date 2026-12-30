const CLOUDINARY_CLOUD_NAME = 'plh06tzn'
const CLOUDINARY_UPLOAD_PRESET = 'salon_rezerwacje'
const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`

/**
 * Uploads an image file to Cloudinary using an unsigned upload preset
 * and returns the resulting secure_url.
 */
export async function uploadDogPhoto(file) {
  if (!file) {
    throw new Error('Nie wybrano pliku ze zdjęciem.')
  }

  const formData = new FormData()
  formData.append('file', file)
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
 * Injects Cloudinary transformation parameters into an upload URL
 * for fast mobile loading.
 */
export function getOptimizedDogPhotoUrl(
  url,
  transform = 'c_fill,w_400,h_400,q_auto,f_auto'
) {
  if (!url || typeof url !== 'string') return ''
  if (!url.includes('/upload/')) return url
  if (url.includes(`/upload/${transform}/`)) return url
  return url.replace('/upload/', `/upload/${transform}/`)
}
