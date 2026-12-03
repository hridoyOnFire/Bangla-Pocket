/**
 * wagmi configuration
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { mainnet } from 'wagmi/chains'
import { arbitrumSepolia, arcTestnet, baseSepolia, polygonAmoy } from 'viem/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'
import { requireChain } from './onchain-facts'

export const ARC_CHAIN_ID = arcTestnet.id

const rpcOf = (chainId: number) => requireChain(chainId).rpcUrls[0]

// Pre-register chain RPC URLs so trace events show correct chain names immediately
for (const chain of [arcTestnet, baseSepolia, arbitrumSepolia, polygonAmoy]) registerChain(chain.id, rpcOf(chain.id))

/**
 * Wallets that announce themselves (MetaMask, Bitget, Trust and others) are discovered automatically
 * through EIP-6963 and appear as extra connectors next to the generic injected one.
 */
export const config = createConfig({
  chains: [arcTestnet, baseSepolia, arbitrumSepolia, polygonAmoy, mainnet], // mainnet needed for ENS resolution
  connectors: [injected()],
  transports: {
    [arcTestnet.id]: http(rpcOf(arcTestnet.id)),
    [baseSepolia.id]: http(rpcOf(baseSepolia.id)),
    [arbitrumSepolia.id]: http(rpcOf(arbitrumSepolia.id)),
    [polygonAmoy.id]: http(rpcOf(polygonAmoy.id)),
    [mainnet.id]: http(), // ENS resolution uses mainnet
  },
})
