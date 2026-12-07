export const projectExtension = '.imagestudio'
export const legacyProjectExtension = '.forma'
export const documentStorageKey = 'imagestudio.document.v1'
export const legacyStorageKey = 'forma.document.v1'

// Project files keep this portable identifier regardless of the deployment path.
export const alpineAsset = '/assets/alpine.jpg'
export function imageUrl(source: string) {
  return source === alpineAsset ? import.meta.env.BASE_URL + 'assets/alpine.jpg' : source
}
