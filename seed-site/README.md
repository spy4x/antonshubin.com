# antonshubin.com

[![status](https://ci.antonshubin.com/api/badges/spy4x/antonshubin.com/status.svg)](https://ci.antonshubin.com/repos/spy4x/antonshubin.com)

Website for Anton Shubin — senior full-stack engineer and tech lead helping non-technical founders
take SaaS products from idea through production operations. It carries the portfolio, the pricing
catalog, the blog and the newsletter signup.

It is built on [Seed](https://github.com/spy4x/seed), a SaaS starter, and takes Seed's later changes
([products.md](docs/products.md)).

## Getting started

```sh
deno install --frozen
deno task init   # writes the env file
deno task dev    # the development stack in compose
```

[docs/development.md](docs/development.md) lists every task, [AGENTS.md](AGENTS.md) holds the rules
for people and agents who change the code, and [docs/README.md](docs/README.md) indexes the docs.

## License

[All rights reserved](LICENSE). The code copied from Seed keeps its
[MIT notice](LICENSES/MIT-seed.txt).
