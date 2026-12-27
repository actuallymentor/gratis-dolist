// Browser preview: signed in for this page load only
let token = null
export const get_token = () => token
export const set_token = async next => {
    token = next
}
