export const EXPLORE_LABELS = Object.freeze({
  attraction: 'Điểm tham quan', hotel: 'Khách sạn', restaurant: 'Nhà hàng', cafe: 'Quán cà phê',
});

/** Read-only presentation metadata; never persists derived prices or URLs to place records. */
export const explorePresentation = (kind, place) => {
  const field = kind === 'attraction' ? 'admissionFee' : kind === 'hotel' ? 'pricePerNight' : 'price';
  const value = place[field];
  const amount = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const coordinates = place.coordinates;
  const validCoordinates = coordinates &&
    Number.isFinite(coordinates.lat) && Math.abs(coordinates.lat) <= 90 &&
    Number.isFinite(coordinates.lng) && Math.abs(coordinates.lng) <= 180;
  const destination = validCoordinates ? `${coordinates.lat},${coordinates.lng}` :
    typeof place.address === 'string' ? place.address.trim() : '';
  let mapUrl = null;
  let directionsUrl = null;
  if (destination) {
    const map = new URL('https://www.google.com/maps/search/');
    map.searchParams.set('api', '1');
    map.searchParams.set('query', destination);
    const directions = new URL('https://www.google.com/maps/dir/');
    directions.searchParams.set('api', '1');
    directions.searchParams.set('destination', destination);
    mapUrl = map.href;
    directionsUrl = directions.href;
  }
  const browseParams = new URLSearchParams({ type: kind });
  const cityId = place.city && typeof place.city === 'object' ? place.city._id : place.city;
  if (cityId) browseParams.set('city', String(cityId));
  return {
    categoryLabel: EXPLORE_LABELS[kind],
    price: {
      amount,
      currency: 'VND',
      unit: kind === 'hotel' ? 'night' : kind === 'attraction' ? 'ticket' : 'reference',
      unitLabel: kind === 'hotel' ? '/ đêm' : kind === 'attraction' ? '/ vé' : 'tham khảo',
      label: kind === 'hotel' ? 'Giá phòng tham khảo' : kind === 'attraction' ? 'Giá vé tham khảo' : 'Chi phí tham khảo',
      isFree: amount === 0,
    },
    mapUrl,
    directionsUrl,
    sharePath: `/places/${kind}/${encodeURIComponent(String(place._id))}`,
    browsePath: `/places?${browseParams}`,
  };
};
