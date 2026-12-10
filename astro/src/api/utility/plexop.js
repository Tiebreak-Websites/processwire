export async function getLegalData(brand = "", lang = "en") {
  let resourceURL = import.meta.env.RESOURCE_URL;
  let url = resourceURL ? resourceURL : "";
  let legal_data_url = `https://${url}/assets/${brand}/${lang}/Websites.json`;
  try {
    const response = await fetch(legal_data_url);
    if (!response.ok) {
      return { error: true, message: `HTTP error! status: ${response.status}` };
    }
    const data = await response.json();
    return data;
  } catch (err) {
    return { error: true, message: err.message || "Unknown error" };
  }
}