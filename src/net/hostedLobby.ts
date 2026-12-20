import { Lobby } from '../../server/lobby'
export { randomRoomCode } from '../../server/lobby'

// The empty connection ID and address are reserved for the host's in-process client.
const local = ''

export class HostedLobby {
  private readonly lobby: Lobby
  private readonly peers = new Map<string, NonNullable<ReturnType<Lobby['connect']>>>()

  constructor(
    name: string,
    private readonly send: (peer: string, data: string | null) => void,
    code: string
  ) {
    if (!/^\d{6}$/.test(code)) throw new Error('Invalid room code')
    this.lobby = new Lobby(name, undefined, { owner: local, code })
  }

  open(peer: string, host: string) {
    if (this.peers.has(peer)) return
    if ((peer === local) !== (host === local)) {
      if (peer !== local) this.send(peer, null)
      return
    }
    const connection = this.lobby.connect(
      host,
      message => this.send(peer, JSON.stringify(message)),
      () => {
        this.peers.delete(peer)
        this.send(peer, null)
      }
    )
    if (connection) this.peers.set(peer, connection)
    else this.send(peer, null)
  }

  receive(peer: string, data: string) {
    this.peers.get(peer)?.receive(data)
  }

  close(peer: string) {
    const connection = this.peers.get(peer)
    this.peers.delete(peer)
    connection?.disconnect()
  }

  tick() {
    this.lobby.tick()
  }
}
