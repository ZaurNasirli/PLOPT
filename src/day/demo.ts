/**
 * An example day for the empty start: public places around Baku, invented amounts, real road lines.
 * It never touches the user's own orders and routes; the page keeps it in memory only.
 */
import type { Order, Route, TruckType } from '../types';
import type { LatLngPair } from './sim';

interface DemoTruck {
  color: string;
  km: number;
  min: number;
  /** name, latitude, longitude, m³, in visiting order */
  stops: [string, number, number, number][];
  /** road line, encoded polyline (5 digits) */
  line: string;
}

const TRUCKS: DemoTruck[] = [
  {
    color: 'hsl(210, 80%, 46%)', km: 65.5, min: 76,
    stops: [['28 May', 40.3795, 49.8486, 4.6], ['Nizami', 40.3735, 49.84, 3.8], ['Bayıl', 40.348, 49.838, 2.6], ['Səbail', 40.36, 49.835, 2.9], ['Gənclik', 40.4003, 49.8517, 3.2], ['Nərimanov', 40.4093, 49.8671, 4.1], ['Dərnəgül', 40.4248, 49.8615, 3.4]],
    line: 'e|kvFui{oH~DbHtNtFh^rFx@s@dEuSj@c@dDvGlEnAjEfFpKDnN`H~PfSxMrU||Ait@zr@ig@bG|Dnq@vYtWbG~cChoAby@dOpf@dDr[lZhiAh_AjaAlkCneBpjDfAnApJxCfDnEZjWbu@z`A}ErCcBpCbHxDrDrTx`@eOxJn`@lBo@tDlTtB|P_GhBwEu[h]kKnCbHhCDnKbT~GxAdH|KnDtBhFHrGfFnBb@rEoBrK~@|[DzDqAfQgOxQgXbLeGUq@iBViIxF}P|WySpOoDn@mJS}Mv@_Ly@JyIc@vCcAI[xCZyCbAHMpEsDxAqMqIShFsFlTiKd@uK{C_G}Qqb@jNyLes@kDsYq^jLsP|JwVjHgHch@{HlB}NsP}MsDmJ[eB_B{QitAeQsf@{TvOvTyNbExLoTdP{ABiA~Bmh@x^sTkn@cB|DsVzQ?xA_FfD?cA?bAvAo@fCwB?yAxXeSnQ|e@x@E}JkZoVsn@ea@ukAk@cFS{n@g@wGuAdBiDCqC_AuH_HoDmAmpBi\\wV{KyYwW{HcDkKQwuApSwq@zAil@jNgc@rEoMnDoIpFaH`LsD|MaBDdBiK{CcOuLZqNcL_AsBPaSfCcEnG_FGkOx@eNsUew@rJkcAeW_y@SkBxBqAQq@yMyTmPoRoNaHqKEkEgFmEoAeDwGk@b@eEtSy@r@i^sFuNuF_EcH',
  },
  {
    color: 'hsl(28, 88%, 48%)', km: 67.2, min: 82,
    stops: [['Yasamal', 40.3772, 49.8143, 3.1], ['Badamdar', 40.343, 49.808, 2.4], ['İnşaatçılar', 40.3905, 49.803, 4.2], ['Əcəmi', 40.4117, 49.813, 3.6], ['Nəsimi', 40.4237, 49.8245, 4.4], ['Azadlıq', 40.4254, 49.8426, 3.9]],
    line: 'e|kvFui{oH~DbHtNtFh^rFx@s@dEuSj@c@dDvGlEnAjEfFpKDnN`H~PfSxMrU||Ait@zr@ig@bG|Dnq@vYtWbG~cChoAby@dO`g@nDb[bZhiAh_AjaAlkCneBpjDfAnApJxCfDnEZjWbu@z`A}ErCcBpCbHxDtHte@oHdCkOfJaW`IdTl{Axi@bTyEpU`@pMdN}@P|E`CB~Dk@OaFv`AaH~Bl@~DeD|E|HnAlEzBa@dRfFxM|V`OeC`qA~BtGzGkIbOmH_JeAPdAQlH~IpImOgHgHwpA_CsJ~A{E}AqKcSqUeGc@dEkD`JcFpHeEtAiPhAsAnI}CvJa[tIk}B~QsAuYi`@pCqFo@_LcHkCoGuHu_@_Cb@oYmGw@nCm@hJeFgAy@lDcC[kBbCqJqTG{C_WwNmP_NkIaJOoHdBSq@sLrGu@iEmm@~KmSoc@}Hi@XvJjAd@yg@yE`@_@ha@o@lAkDm@eVwRcYuLa\\uAubBnNs]zAqH~BaFoU_KqPeU_[kGW}HpDgD|D{Ia@aCwK}FgHaDeJcQl@uF{QmS{SqAwDqk@wAgCki@z@kJg@wKRgo@}F_BcFoDeGuKqQmU_FqAwGuGeHgD}AoHlBaN{CcOuLZqNcL_AsBPaSfCcEnG_FGkOx@eNsUew@rJkcAeW_y@SkBxBqAQq@yMyTmPoRoNaHqKEkEgFmEoAeDwGk@b@eEtSy@r@i^sFuNuF_EcH',
  },
  {
    color: 'hsl(152, 70%, 34%)', km: 68.9, min: 85,
    stops: [['Maştağa', 40.529, 50.003, 2.2], ['Buzovna', 40.518, 50.116, 2.8], ['Mərdəkan', 40.492, 50.14, 3.5], ['Qala', 40.443, 50.166, 1.7], ['Bilgəh', 40.565, 50.04, 2.4], ['Nardaran', 40.556, 50.006, 1.9]],
    line: 'e|kvFui{oH~DbHtNtFd]lFrAWnEkTj@c@m@uAVcCzIil@@oC`J{i@wMw]c@yDhAmAu@sFj@m@m@gI~@q@UkE`IJdSwFfOwHd@oHqYeT}H_J_Ja\\{@mG}JuKeTiNoEeMhFcACiD{@qBn@i@o@h@z@pBBhDiFbAyDyKsAsJrDeACcLdAoI~Tui@hA{@jJq\\pGsq@~M}w@v@u\\vJe_@rDqWXur@{IenGX}Hb@e@oD{IWoMcCaFlBoDzL}IwCaQ`Bq@Tv@Uw@aBp@eBmO`MyY`LaLlCaIx@mGvXuGjLiF`T}BzEwAhGvAdKu@?iAdDqBxAgEnToUbFgD`Dc@?yAnCoEfGoBjKkAtEpLrFl@vk@cYzo@{]pArJjBdFp`@zm@hVvd@r@AhLsSrFaQTlCcAjP^\\nB__@rBkOtt@}jC~Hc_@hLvApL`EMpDeAp@dAq@LqDqLaEiLwAtJqg@`DmIQeAo@NeAzDiVlmAut@vjCyBzO}Dxu@_DzNgEzIqDnEeXjWeHzEgTxUi]h\\_BWuOk_@cGeR}CiByDHmrCt_B}c@~JinAnSao@bRaGnEeHnKyWf[}uDjvBgQ`NoS|TiKnIeHhCwIn@WpBsEbJmJtNkDjMuFdBxBnM|FzN|EdIlLr]lE~Bh@hAjK{AbHcDbPoDlEmDjGeBzOVvG`O}A|Af@nAm@eBbBgAzGzPvLfb@rIzMd\\tq@bLrJfJhFkItLsBjHwB~ToE`X|BpNkKOjKN~ClWpMxk@dFxCzHpIbKxL~MpTvEnDvEzG]dCbBfIfDdJvFYvBjn@b@bb@`B~EfVda@tNoAXtCeAxAz@nArVbYpCbGnJxChCtDk@b@eEtSy@r@i^sFuNuF_EcH',
  },
  {
    color: 'hsl(345, 78%, 45%)', km: 91.8, min: 110,
    stops: [['Novxanı', 40.529, 49.785, 2.7], ['Sumqayıt, Mərkəz', 40.586, 49.66, 5.2], ['Sumqayıt, Sahil', 40.593, 49.683, 4.8], ['Corat', 40.5728, 49.705, 3], ['Saray', 40.5333, 49.7167, 2.1], ['Xırdalan', 40.4485, 49.755, 4], ['Masazır', 40.48, 49.77, 3.3]],
    line: 'e|kvFui{oH~DbHtNtFh^rFx@s@dEuSj@c@dDvGlEnAjEfFpKDnN`HlPnRxMxTJ^sCbBxXj|@sJjcArUdw@u@pKOpQ{FlFgCbEI~ShPxNtL[zCbOmB`N|AnHdHfDvGtG~EpApQlUdGtKbFnD|F~ASfo@f@vKy@tKnDdt@pHng@nf@\\bIlAmArNOl[rLze@g@zYeYd`@gHxGqY`FieBd`Awo@pf@mF^sC`H_WzRwAxEwVjfBmGfI{KjCeFlC|Bn@DzHE{H}Bo@__@dV_F`BoFRaY{CuH?_XpDqf@hMk]\\qKlCsGfGwZxBkOdL}PrDsNpHfCtOv@hU[foEeFdpAcOfiBwH|o@aXzj@jBlCu[xSjU|s@uQj^qEpC`Xvz@}@~L_R{G^aAd@Pm@QW`AiGgBS{@}DI_B{B_NfHoe@u}AlNgJqJuZpXwPtAfFm@^]cA\\bAn@e@wAaF`g@wY|P{OZKlF|OdX_k@dJs{@`@HNuAxJsBxBuAvDhDPzBMsFvB_K|p@jDU`HrB{T``@hGd@qGv@eAjd@qLz\\uEpLcKnk@m_@vJv[nOuJr@zBs@{Bj[_S~K}Bt@oEzJaFnPqErL_AnJjFvIn@j{B_SlO}Dfi@eXfJiBvFDzDbArKtFxFdIzFeMljAemArzAuzB|A|AuCfH~BvI|L`MFbCtB@tAnEu@TKrB@{@aEReHfCmB`FmJ}K_GuEsNFsFvAe@{GcF_KyCiVsI{PuBpBe@Mg@}Ah@wAm@sAkGiFmSbH_BxAi@vBgA_@cEeDe[}e@yEhAeEfJwE~F_L{JmB|ElB}E~KzJvE_GdEgJnEkAyA}CvFoKrAyMo@qIyHyFWmAjJwRlGgCG{GlAiEvHuAxJ@|@P~CrEnLDHqBzE`@~g@eZaRyTsIqFmAiCkEic@kAuZ{EcMqKscBMkMmA[g^yc@mz@}zCmS{SqAwDqk@wAgCki@z@kJg@wKLuo@wFqAcFoDeGuKeR}UkEaAwGuGeHgD}AoHlBaN{CcOuLZiPyNH_TfCcEnG_FGkOx@eNsUew@rJkcAeW_y@SkBxBqAQq@yMyTmPoRoNaHqKEkEgFmEoAeDwGk@b@eEtSy@r@i^sFuNuF_EcH',
  },
  {
    color: 'hsl(268, 58%, 50%)', km: 82.2, min: 93,
    stops: [['Suraxanı', 40.415, 50.01, 2.8], ['Yeni Günəşli', 40.37, 49.999, 4.2], ['Hövsan', 40.376, 50.085, 2.5], ['Həzi Aslanov', 40.3729, 49.9537, 3.9], ['Əhmədli', 40.3849, 49.954, 4.5], ['Neftçilər', 40.4105, 49.944, 3.3], ['Bakıxanov', 40.42, 49.965, 3.7]],
    line: 'e|kvFui{oH~DbHtNtFh^rFx@s@dEuSj@c@dDvGlEnAjEfFpKDnN`H~PfSxMrU||Ait@zr@ig@bG|Dnq@vYtWbG~cChoAp}@~OtSz@fUgA~BrB?xAq@dAqA@_DqDaEeMmEkj@`DqcBy@m[dAkK`Imc@zCgPvMmg@`d@}gAzPg_@`HoMdC{@xOwXd@d@RfDh@Hj@kAwAoBnT}ZpBTzBtCz@c@x@uDhB}CkAaDtB_AvBnDzAlGH|CcBjC{HnCjF~B`EbOzi@g@pf@lMdWhJ~@fGhErEjCsFhMhBbTsGdJoFro@]|s@nr@~Oc^kBaAx@gCoGkCsBoCrBnCnGjCy@fCjB`AvR}fAzNqQbDoA~CPlMdOhJ{NpTiPfDxVr@AeK_u@mKmkBq\\}sBB{Dr@uCvLePU{MkBeL\\sF_A_GuV{]uKv@kHwn@qKqk@uIyBePo@oDd@qFbGmCPcNbGsLjJkS`LLj@_o@d^LhKs@tBnTp]pE`NjEnAdDtDnZzg@~Qpf@vJ~c@pEja@tAn^B`UgC`kBf@jOhBhLxDpL|ErIrl@lh@dJnO|DbObMt`AdEpQfCbGhF`EpMrBxZxRrDrCrH~LXdEcGxZh@hMSdD_AvBsD`CqDkDgLgD}_AlKas@pAjBZ^x@i@bd@oj@yAoDwBwDdBybBf@ywAz~@gAo@eRqm@q@BvTlr@f@oAgAoAoFgPeKg^xC{LpAie@c@KiBlCgRlLsOye@uBk@}B{G|BzG_eA~p@sB`GgQwKyDeHmRmMwAmFiAYm@dBbBxUkB~Us@|B{CAo@~PuBtH{A|L`DlTU|AlB|GlBpVuC~PgE|BuU}Aaw@qN}cCeoAaW{FiFoFoKaE{NcDmVkMwS~Lm_@bZe|Avs@sMaU_QgSoNaHqKEkEgFmEoAeDwGk@b@eEtSy@r@i^sFuNuF_EcH',
  },
  {
    color: 'hsl(186, 82%, 34%)', km: 51.2, min: 62,
    stops: [['Zabrat', 40.477, 49.941, 1.4], ['Sabunçu', 40.4425, 49.948, 1.8], ['Xətai', 40.3833, 49.8717, 2], ['Qara Qarayev', 40.4172, 49.934, 2.2], ['Koroğlu', 40.421, 49.918, 1.1]],
    line: 'e|kvFui{oH~DbHtNtFh^rFx@s@dEuSj@c@dDvGlEnAjEfFpKDnN`H~PfSxMrU||Ait@zr@ig@bG|Dnq@vYbFhBpKhAvKvFgDtJiAxIeDbJ}AbMg@y@f@x@|AcMdDcJhAyIfDuJvgAli@tr@f_@zP|CjAiGnJsLzLqXzDuFlO|K|BLvAga@s@?r@?ElIk@dAe@rTzKb@rGrf@zEbP~G|Jd{ApoAjaAlkCneBpjDfAnApJxCxDtChDQzNdB|MoBdCgGfIgAaB{WjCe@RzCS{CbBUnEds@ga@|EiCiCiAgLcAsBoJ{@sVeH}AsA}dBeiD}\\o~@kXwv@w@sGjA_D`YmSzCKn@sAyAaFlHam@_OoEtAqLsEeALaAaA]LaAM`A`A\\M`AzUxFeLr}@iAxDwY~TcCd@aIiQ}LyKgEYyEeBoq@ek@aEcF}A}KgCeDwd@ZwLkAcv@eN{dCqoAaW{FiFoFoKaE{NcDmVkMwS~Lm_@bZe|Avs@sMaU_QgSoNaHqKEkEgFmEoAeDwGk@b@eEtSy@r@i^sFuNuF_EcH',
  },
];

/** two small orders nobody took yet: the page shows how it finds room for them */
const FREE: [string, number, number, number][] = [['Binəqədi', 40.4640, 49.8230, 1.6], ['Ramana', 40.4560, 49.9830, 0.9]];

/** kg in a m³ of the example */
const KG_PER_M3 = 165;

export function decodeLine(s: string): LatLngPair[] {
  const out: LatLngPair[] = [];
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let shift = 0, v = 0, b: number;
    do { b = s.charCodeAt(i++) - 63; v |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    return v & 1 ? ~(v >> 1) : v >> 1;
  };
  while (i < s.length) { lat += next(); lng += next(); out.push([lat / 1e5, lng / 1e5]); }
  return out;
}

export interface DemoDay { orders: Order[]; routes: Route[] }

/** `date` as the app writes shipping dates (dd.mm.yyyy); `truckTypes` are the user's own trucks */
export function demoDay(date: string, truckTypes: readonly TruckType[], serviceMin: number): DemoDay {
  const orders: Order[] = [];
  const routes: Route[] = [];
  const add = (key: string, [name, lat, lng, m3]: DemoTruck['stops'][number], routeId?: string): string => {
    const id = `demo-${key}`;
    orders.push({
      id, orderNumber: `D-${orders.length + 1}`, customerName: name, code: '', weight: Math.round(m3 * KG_PER_M3), volume: m3, region: '', satir: 1,
      days: [1], timeSlot: 'День', shippingDate: date, lat, lng, status: routeId ? 'in-route' : 'not-in-route', ...(routeId ? { routeId } : {}),
    });
    return id;
  };
  const trucks = [...truckTypes].sort((a, b) => a.rank - b.rank);
  TRUCKS.forEach((t, i) => {
    const id = `demo-r${i + 1}`;
    const orderIds = t.stops.map((s, k) => add(`${i + 1}-${k + 1}`, s, id));
    const volume = t.stops.reduce((s, x) => s + x[3], 0);
    // the smallest of the user's trucks that takes the load
    const truck = trucks.find(x => x.maxVolume >= volume && x.maxWeight >= volume * KG_PER_M3) ?? trucks[trucks.length - 1];
    routes.push({
      id, name: `${i + 1}`, color: t.color, orderIds, isVisible: true, distance: t.km, roadDistanceKm: t.km, roadDurationMin: t.min, routingSource: 'OSRM',
      isRealRoad: true, drivingDurationMin: t.min, serviceDurationMin: serviceMin * t.stops.length, geometry: decodeLine(t.line), truckTypeId: truck?.id,
      departureMin: 7 * 60 + 30 + i * 15,
    });
  });
  FREE.forEach((s, k) => add(`free-${k + 1}`, s));
  return { orders, routes };
}
