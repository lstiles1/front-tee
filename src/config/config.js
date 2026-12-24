const RAPIDAPI_HOST = "text-to-image7.p.rapidapi.com";

const config = {
  rapidApi: {
    host: RAPIDAPI_HOST,
    // Playground endpoint name is generateV2; the documented HTTP route is GET /
    endpointName: "generateV2",
    url: `https://${RAPIDAPI_HOST}/`,
    timeoutMs: 90000,
  },
};

export default config;
