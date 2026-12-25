import Logger from "../../utils/log/log";

// consts
const console = new Logger("🗺 locate.js");
const LOC_CACHE_KEY = "loc-cache";
const LOC_ASKED_KEY = "loc-asked";
const LOC_CACHE_MS = 1000 * 60 * 2;

// True once a lookup has worked since the app was opened: another won't prompt
let allowedThisSession = false;

type LocationLookupResponse = {
  time: number
  latitude: number
  longitude: number
}

/**
 * Look up the location, prompting for permission if the browser wants to.
 * For things the user just asked for (a map, turning location on). Anything
 * that runs by itself should use locateQuietly.
 */
const locate = ():Promise<LocationLookupResponse> => {
  let getRealLocation = ():Promise<LocationLookupResponse> => {
    return new Promise((resolve, reject) => {
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            let payload = {
              time: new Date().getTime(),
              latitude: pos.coords.latitude,
              lat: pos.coords.latitude,
              longitude: pos.coords.longitude,
              lng: pos.coords.longitude,
            };
            allowedThisSession = true;
            localStorage.setItem(LOC_CACHE_KEY, JSON.stringify(payload));
            resolve(payload);
          },
          (e) => {
            // console.error(e);
            reject(e);
          },
          {
            timeout: 3000,
          }
        );
      } catch (e) {
        reject(e);
      }
    });
  };

  return new Promise((resolve, reject) => {
    let cachedRaw = JSON.parse(localStorage.getItem(LOC_CACHE_KEY) || "null");

    try {
      if (cachedRaw) {
        if (new Date().getTime() - cachedRaw.time < LOC_CACHE_MS) {
          resolve({
            time: cachedRaw.time,
            latitude: cachedRaw.latitude,
            longitude: cachedRaw.longitude,
          });
        } else {
          if (!navigator.geolocation) {
            reject({ message: "No geolocation service found" });
          } else {
            getRealLocation().then(resolve).catch(reject);
          } // end if have geo lookup
        } // end if cache exists
      } else {
        getRealLocation().then(resolve).catch(reject);
      }
    } catch (e) {
      reject(e);
    }
  });
};

export default locate;

const willPrompt = async (): Promise<boolean> => {
  if (allowedThisSession) return false;
  try {
    const { state } = await navigator.permissions.query({ name: "geolocation" });
    return state === "prompt";
  } catch (e) {
    return true; // can't tell, so assume it would
  }
};

/**
 * Look up the location in the background (app open, saving a log) without nagging.
 *
 * Some browsers forget the answer every time the app closes (iPhone home screen
 * apps do), so a plain lookup would prompt on every open. This prompts at most
 * once per device, ever; after that it only looks when permission still stands.
 * Resolves to undefined when there is no location to give.
 */
export const locateQuietly = async (): Promise<LocationLookupResponse | undefined> => {
  try {
    const cached = JSON.parse(localStorage.getItem(LOC_CACHE_KEY) || "null");
    const cacheIsFresh = cached && new Date().getTime() - cached.time < LOC_CACHE_MS;
    if (!cacheIsFresh && (await willPrompt())) {
      // A cached location, however old, means they were asked before this flag existed
      if (cached || localStorage.getItem(LOC_ASKED_KEY)) return undefined;
      localStorage.setItem(LOC_ASKED_KEY, "1");
    }
    return await locate();
  } catch (e) {
    return undefined;
  }
};
