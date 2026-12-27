// Which pages the window may show. Pure, so it's tested without Electron

/**
 * @param {string} url
 * @param {string} origin - where Dolist lives
 * @returns {`here`|`browser`|`nowhere`} here = the app itself; browser = a link the user's own browser opens
 */
export const place_of = ( url, origin ) => {
    try {
        const { origin: target, protocol } = new URL( url )
        if( target === origin ) return `here`
        return [ `https:`, `http:`, `mailto:` ].includes( protocol ) ? `browser` : `nowhere`
    } catch {
        return `nowhere`
    }
}
