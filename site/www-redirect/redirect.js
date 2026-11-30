// www.highteagame.com -> highteagame.com, permanently.
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = 'highteagame.com';
    return Response.redirect(url.toString(), 301);
  },
};
