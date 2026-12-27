// Offer JSON (string or value) as a file download
export const download_json = ( filename, data ) => {
    const text = typeof data === `string` ? data : JSON.stringify( data, null, 2 )
    const url = URL.createObjectURL( new Blob( [ text ], { type: `application/json` } ) )
    const link = Object.assign( document.createElement( `a` ), { href: url, download: filename } )
    link.click()
    setTimeout( () => URL.revokeObjectURL( url ), 1_000 )
}
