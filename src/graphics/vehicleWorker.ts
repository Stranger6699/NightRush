import { buildBody } from './body'
import { buildCabin } from './cabinGeometry'
import { packBody, packCabin, type VehicleJob, type VehicleResult } from './vehicleBuffers'

self.onmessage = ({ data: { model, cabin } }: MessageEvent<VehicleJob>) => {
  const transfer: ArrayBuffer[] = []
  const result: VehicleResult = cabin
    ? { model, cabin: packCabin(buildCabin(model, true), transfer) }
    : { model, body: packBody(buildBody(model), transfer) }
  self.postMessage(result, { transfer })
}
