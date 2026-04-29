<!-- <template><h1 class="p-6 text-2xl">Welcome to DOC Page</h1></template> -->


<template>
  <div>
    <h2>n8n Workflows</h2>
    <button @click="loadWorkflows">Load Workflows</button>
    <ul>
      <li v-for="wf in workflows" :key="wf.id">
        {{ wf.name }} (ID: {{ wf.id }})
      </li>
    </ul>
  </div>
</template>

<script>
import axios from "axios"

export default {
  name: "N8nWorkflows",
  data() {
    return {
      workflows: []
    }
  },
  methods: {
    async loadWorkflows() {
      try {
        const res = await axios.get("https://n8n.favor100.site/api/v1/workflows", {
          headers: {
            "Accept": "application/json",
            "X-N8N-API-KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI5ZDg2MDc0Yi02ZDAxLTQ2MTAtOTc5OS1iYzVkNmY4ZjNiYzMiLCJpc3MiOiJuOG4iLCJhdWQiOiJwdWJsaWMtYXBpIiwiaWF0IjoxNzYwNDM0Njk1fQ.COdyCTJtbEdKtV3r7d7_v2NBnHYxYOyzxQaEVqeS_PY"
          }
        })
        this.workflows = res.data.data   // n8n returns { data: [ ...workflows ] }
      } catch (err) {
        console.error("Error fetching workflows:", err)
      }
    }
  }
}
</script>

